import "server-only"

import { eq } from "drizzle-orm"

import { auth, GMAIL_SCOPES } from "@/lib/auth"
import { db } from "@/lib/db"
import { account } from "@/lib/db/schema"

const API = "https://gmail.googleapis.com/gmail/v1/users/me"

export class GmailError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

export type GmailAccount = { userId: string; accountId: string; scope: string | null }

/** The Google account that granted Gmail access. AptHunt syncs a single mailbox. */
export async function getGmailAccount(): Promise<GmailAccount | null> {
  const rows = await db
    .select({ userId: account.userId, accountId: account.id, scope: account.scope })
    .from(account)
    .where(eq(account.providerId, "google"))
  return rows.find((r) => GMAIL_SCOPES.every((s) => r.scope?.includes(s))) ?? null
}

export type Gmail = {
  get<T>(path: string, params?: Record<string, string | string[] | undefined>): Promise<T>
  post<T>(path: string, body: unknown): Promise<T>
}

export async function gmailClient(gmailAccount: GmailAccount): Promise<Gmail> {
  const { accessToken } = await auth.api.getAccessToken({
    body: { accountId: gmailAccount.accountId, userId: gmailAccount.userId },
  })
  if (!accessToken) throw new GmailError("No Gmail access token; reconnect Gmail in Settings.", 401)

  async function request<T>(method: string, path: string, init?: { params?: Record<string, string | string[] | undefined>; body?: unknown }) {
    const url = new URL(`${API}${path}`)
    for (const [k, v] of Object.entries(init?.params ?? {})) {
      if (v === undefined) continue
      for (const value of Array.isArray(v) ? v : [v]) url.searchParams.append(k, value)
    }
    const res = await fetch(url, {
      method,
      signal: AbortSignal.timeout(20_000),
      headers: {
        authorization: `Bearer ${accessToken}`,
        ...(init?.body ? { "content-type": "application/json" } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    })
    if (!res.ok) throw new GmailError(`Gmail ${method} ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`, res.status)
    return (await res.json()) as T
  }

  return {
    get: (path, params) => request("GET", path, { params }),
    post: (path, body) => request("POST", path, { body }),
  }
}

export type GmailMessageRaw = {
  id: string
  threadId: string
  labelIds?: string[]
  snippet?: string
  internalDate?: string
  raw?: string
}

export type GmailListResponse = { messages?: { id: string; threadId: string }[]; nextPageToken?: string }

export type GmailHistoryResponse = {
  history?: { messagesAdded?: { message: { id: string; threadId: string; labelIds?: string[] } }[] }[]
  historyId?: string
  nextPageToken?: string
}

export async function ensureLabel(gmail: Gmail, name = "AptHunt"): Promise<string> {
  const { labels = [] } = await gmail.get<{ labels?: { id: string; name: string }[] }>("/labels")
  const existing = labels.find((l) => l.name === name)
  if (existing) return existing.id
  const created = await gmail.post<{ id: string }>("/labels", {
    name,
    labelListVisibility: "labelShow",
    messageListVisibility: "show",
  })
  return created.id
}

export function base64UrlDecode(data: string) {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64")
}

export function base64UrlEncode(data: string | Buffer) {
  return Buffer.from(data).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}
