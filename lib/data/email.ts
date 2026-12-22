import "server-only"

import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm"

import { db } from "@/lib/db"
import { emailMessages, emailThreads, gmailSyncState, listings, photos, type EmailMessage, type EmailThread } from "@/lib/db/schema"
import { getGmailAccount } from "@/lib/email/gmail"
import { requireUser } from "@/lib/session"

export type ThreadWithMessages = EmailThread & { messages: EmailMessage[] }

async function withMessages(threads: EmailThread[]): Promise<ThreadWithMessages[]> {
  if (!threads.length) return []
  const messages = await db
    .select()
    .from(emailMessages)
    .where(
      inArray(
        emailMessages.threadId,
        threads.map((t) => t.id)
      )
    )
    .orderBy(asc(emailMessages.sentAt))
  return threads.map((t) => ({ ...t, messages: messages.filter((m) => m.threadId === t.id) }))
}

export async function getThreadsForListing(listingId: string) {
  await requireUser()
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return []
  const threads = await db
    .select()
    .from(emailThreads)
    .where(and(eq(emailThreads.listingId, listingId), inArray(emailThreads.matchStatus, ["auto", "confirmed"])))
    .orderBy(desc(emailThreads.lastMessageAt))
  return withMessages(threads)
}

export type InboxListing = {
  id: string
  address: string | null
  unit: string | null
  title: string | null
  grossRent: number | null
  netEffectiveRent: number | null
  beds: number | null
  neighborhood: string | null
  status: (typeof listings.$inferSelect)["status"]
  photo: string | null
}

export type InboxThread = EmailThread & {
  lastFrom: string | null
  messageCount: number
}

export async function getInbox() {
  await requireUser()
  const threads = await db
    .select()
    .from(emailThreads)
    .where(ne(emailThreads.matchStatus, "ignored"))
    .orderBy(desc(emailThreads.lastMessageAt))
    .limit(500)

  const stats = threads.length
    ? await db
        .select({
          threadId: emailMessages.threadId,
          count: sql<number>`count(*)::int`,
          lastFrom: sql<string | null>`(array_agg(coalesce(${emailMessages.fromName}, ${emailMessages.fromEmail}) order by ${emailMessages.sentAt} desc))[1]`,
        })
        .from(emailMessages)
        .where(
          inArray(
            emailMessages.threadId,
            threads.map((t) => t.id)
          )
        )
        .groupBy(emailMessages.threadId)
    : []

  const listingIds = [
    ...new Set(threads.flatMap((t) => [t.listingId, ...t.candidates.map((c) => c.listingId)]).filter(Boolean) as string[]),
  ]
  const listingRows = listingIds.length
    ? await db
        .select({
          id: listings.id,
          address: listings.address,
          unit: listings.unit,
          title: listings.title,
          grossRent: listings.grossRent,
          netEffectiveRent: listings.netEffectiveRent,
          beds: listings.beds,
          neighborhood: listings.neighborhood,
          status: listings.status,
        })
        .from(listings)
        .where(inArray(listings.id, listingIds))
    : []
  const photoRows = listingIds.length
    ? await db
        .selectDistinctOn([photos.listingId], { listingId: photos.listingId, blobUrl: photos.blobUrl, sourceUrl: photos.sourceUrl })
        .from(photos)
        .where(inArray(photos.listingId, listingIds))
        .orderBy(photos.listingId, asc(photos.position))
    : []

  const listingMap: Record<string, InboxListing> = Object.fromEntries(
    listingRows.map((l) => {
      const p = photoRows.find((r) => r.listingId === l.id)
      return [l.id, { ...l, photo: p ? (p.blobUrl ?? p.sourceUrl) : null }]
    })
  )

  return {
    threads: threads.map<InboxThread>((t) => {
      const s = stats.find((x) => x.threadId === t.id)
      return { ...t, lastFrom: s?.lastFrom ?? null, messageCount: s?.count ?? 0 }
    }),
    listings: listingMap,
  }
}

export async function getThread(threadId: string) {
  await requireUser()
  const thread = await db.query.emailThreads.findFirst({ where: eq(emailThreads.id, threadId) })
  if (!thread) return null
  const [withMsgs] = await withMessages([thread])
  return withMsgs
}

export async function getUnreadThreadCount() {
  await requireUser()
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(emailThreads)
    .where(and(eq(emailThreads.unread, true), ne(emailThreads.matchStatus, "ignored")))
  const [triage] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(emailThreads)
    .where(eq(emailThreads.matchStatus, "suggested"))
  return { unread: row?.count ?? 0, suggested: triage?.count ?? 0 }
}

export async function getGmailStatus() {
  await requireUser()
  const gmailAccount = await getGmailAccount()
  const state = await db.query.gmailSyncState.findFirst({ where: eq(gmailSyncState.id, 1) })
  return {
    connected: Boolean(gmailAccount),
    emailAddress: state?.emailAddress ?? null,
    lastSyncAt: state?.lastSyncAt ?? null,
    lastError: state?.lastError ?? null,
    pending: state?.pending.length ?? 0,
  }
}
