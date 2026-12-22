import "server-only"

import { eq, inArray, sql } from "drizzle-orm"

import { db } from "@/lib/db"
import {
  appSettings,
  contacts,
  emailMessages,
  emailThreads,
  gmailSyncState,
  listingContacts,
  listings,
  type EmailThread,
} from "@/lib/db/schema"
import {
  base64UrlDecode,
  ensureLabel,
  getGmailAccount,
  gmailClient,
  GmailError,
  type Gmail,
  type GmailHistoryResponse,
  type GmailListResponse,
  type GmailMessageRaw,
} from "@/lib/email/gmail"
import {
  addressSearchPhrases,
  decideMatch,
  isListingSiteEmail,
  LISTING_SITE_DOMAINS,
  mergeCandidates,
  scoreMessage,
  type MatchListing,
} from "@/lib/email/match"
import { parseRawEmail, sanitizeEmailHtml } from "@/lib/email/parse"
import { INACTIVE_STATUSES } from "@/lib/listing-fields"
import { linkContact } from "@/lib/listings/save"

const BATCH = 40
const FETCH_CONCURRENCY = 8
const MAX_PAGES_PER_QUERY = 5
const NOISE_LABELS = ["CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL", "CATEGORY_FORUMS", "SPAM", "TRASH"]

export type SyncContext = {
  gmail: Gmail
  myEmail: string
  listings: MatchListing[]
  knownContacts: Set<string>
  labelId: string | null
  archive: boolean
  enqueue: (ids: string[]) => void
}

export type SyncResult =
  | { status: "not_connected" }
  | { status: "ok"; processed: number; linked: number; remaining: number }
  | { status: "error"; error: string }

async function getState() {
  await db.insert(gmailSyncState).values({ id: 1 }).onConflictDoNothing()
  return (await db.query.gmailSyncState.findFirst({ where: eq(gmailSyncState.id, 1) }))!
}

export async function loadMatchListings(): Promise<{ listings: MatchListing[]; knownContacts: Set<string> }> {
  const rows = await db
    .select({
      id: listings.id,
      addrKey: listings.addrKey,
      unit: listings.unit,
      canonicalUrl: listings.canonicalUrl,
      source: listings.source,
      sourceListingId: listings.sourceListingId,
      grossRent: listings.grossRent,
      status: listings.status,
    })
    .from(listings)
  const links = await db
    .select({ listingId: listingContacts.listingId, email: contacts.email })
    .from(listingContacts)
    .innerJoin(contacts, eq(contacts.id, listingContacts.contactId))
  const knownContacts = new Set(links.map((l) => l.email).filter((e): e is string => Boolean(e)))
  return {
    knownContacts,
    listings: rows.map((r) => ({
      ...r,
      active: !INACTIVE_STATUSES.includes(r.status),
      contactEmails: links.filter((l) => l.listingId === r.id && l.email).map((l) => l.email!),
    })),
  }
}

function gmailDate(date: Date) {
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
}

async function searchIds(gmail: Gmail, q: string) {
  const ids: string[] = []
  let pageToken: string | undefined
  for (let page = 0; page < MAX_PAGES_PER_QUERY; page++) {
    const res = await gmail.get<GmailListResponse>("/messages", { q, maxResults: "100", pageToken })
    ids.push(...(res.messages ?? []).map((m) => m.id))
    pageToken = res.nextPageToken
    if (!pageToken) break
  }
  return ids
}

/** Batch search terms into queries Gmail accepts (it rejects very long `q` strings). */
function batchQueries(prefix: string, terms: string[], maxLength = 900) {
  const queries: string[] = []
  let current: string[] = []
  for (const term of terms) {
    if (current.length && `${prefix} (${[...current, term].join(" OR ")})`.length > maxLength) {
      queries.push(`${prefix} (${current.join(" OR ")})`)
      current = []
    }
    current.push(term)
  }
  if (current.length) queries.push(`${prefix} (${current.join(" OR ")})`)
  return queries
}

function listingTerms(listing: MatchListing) {
  const terms = listing.addrKey ? addressSearchPhrases(listing.addrKey) : []
  for (const email of listing.contactEmails) terms.push(`from:${email}`, `to:${email}`)
  if (listing.sourceListingId) terms.push(`"${listing.sourceListingId}"`)
  return terms
}

export async function processMessage(ctx: SyncContext, message: GmailMessageRaw): Promise<"stored" | "linked" | "skipped"> {
  if (!message.raw) return "skipped"
  const parsed = await parseRawEmail(base64UrlDecode(message.raw))
  const labels = message.labelIds ?? []
  const direction = parsed.fromEmail === ctx.myEmail ? "out" : "in"
  const thread = await db.query.emailThreads.findFirst({ where: eq(emailThreads.id, message.threadId) })

  const candidates = scoreMessage(
    {
      subject: parsed.subject,
      text: parsed.text,
      urls: parsed.urls,
      fromEmail: parsed.fromEmail,
      replyTo: parsed.replyTo,
      toEmails: [...parsed.toEmails, ...parsed.ccEmails],
    },
    ctx.listings
  )
  const participants = [parsed.fromEmail, parsed.replyTo, ...parsed.toEmails]
  const fromSite = isListingSiteEmail(parsed.fromEmail) || isListingSiteEmail(parsed.replyTo)
  const noisy = labels.some((l) => NOISE_LABELS.includes(l))
  const relevant =
    Boolean(thread) ||
    (candidates[0]?.score ?? 0) >= 40 ||
    participants.some((p) => p && ctx.knownContacts.has(p)) ||
    (fromSite && !noisy)
  if (!relevant) return "skipped"

  const sentAt = parsed.sentAt ?? new Date(Number(message.internalDate ?? Date.now()))
  let linkedNow: { threadId: string; listingId: string } | null = null

  if (!thread) {
    const decision = decideMatch(candidates)
    await db.insert(emailThreads).values({
      id: message.threadId,
      subject: parsed.subject,
      snippet: message.snippet ?? parsed.cleanText.slice(0, 200),
      lastMessageAt: sentAt,
      unread: direction === "in" && labels.includes("UNREAD"),
      listingId: decision.listingId,
      matchStatus: decision.status,
      matchMethod: candidates[0]?.reasons[0] ?? null,
      matchScore: decision.score,
      candidates,
    })
    if (decision.status === "auto") linkedNow = { threadId: message.threadId, listingId: decision.listingId }
  } else {
    const newer = !thread.lastMessageAt || sentAt > thread.lastMessageAt
    const update: Partial<EmailThread> = {
      lastMessageAt: newer ? sentAt : thread.lastMessageAt,
      snippet: newer ? (message.snippet ?? thread.snippet) : thread.snippet,
      unread: thread.unread || (direction === "in" && labels.includes("UNREAD")),
    }
    if (thread.matchStatus === "suggested" || thread.matchStatus === "unmatched") {
      const merged = mergeCandidates(thread.candidates, candidates)
      const decision = decideMatch(merged)
      Object.assign(update, {
        candidates: merged,
        matchStatus: decision.status,
        listingId: decision.listingId,
        matchScore: decision.score,
        matchMethod: merged[0]?.reasons[0] ?? null,
      })
      if (decision.status === "auto") linkedNow = { threadId: thread.id, listingId: decision.listingId }
    }
    await db.update(emailThreads).set(update).where(eq(emailThreads.id, thread.id))
  }

  await db
    .insert(emailMessages)
    .values({
      id: message.id,
      threadId: message.threadId,
      rfcMessageId: parsed.rfcMessageId,
      inReplyTo: parsed.inReplyTo,
      references: parsed.references,
      fromName: parsed.fromName,
      fromEmail: parsed.fromEmail,
      replyTo: parsed.replyTo,
      toEmails: parsed.toEmails,
      ccEmails: parsed.ccEmails,
      subject: parsed.subject,
      sentAt,
      direction,
      snippet: message.snippet ?? null,
      text: parsed.text,
      html: parsed.html ? sanitizeEmailHtml(parsed.html) : null,
      cleanText: parsed.cleanText,
      extracted: { urls: parsed.urls.slice(0, 50), addresses: [] },
      labelIds: labels,
    })
    .onConflictDoNothing()

  if (linkedNow) {
    await onThreadLinked(ctx, linkedNow.threadId, linkedNow.listingId)
    return "linked"
  }
  return "stored"
}

const NO_REPLY = /no-?reply|do-?not-?reply|notifications?@|mailer-daemon/i

/**
 * After a thread is linked to a listing: remember the agent, move the listing to
 * "Contacted", label the thread in Gmail, and pull in the rest of the thread.
 */
async function onThreadLinked(ctx: SyncContext | null, threadId: string, listingId: string) {
  const messages = await db.select().from(emailMessages).where(eq(emailMessages.threadId, threadId))
  const myEmail = ctx?.myEmail
  const seen = new Set<string>()
  for (const m of messages.filter((m) => m.direction === "in")) {
    for (const email of [m.replyTo, m.fromEmail]) {
      if (!email || email === myEmail || NO_REPLY.test(email) || seen.has(email)) continue
      seen.add(email)
      await linkContact(listingId, { email, name: m.fromName })
    }
  }

  const listing = await db.query.listings.findFirst({ where: eq(listings.id, listingId) })
  if (listing && listing.status === "saved") {
    const first = messages.reduce<Date | null>((min, m) => (!min || m.sentAt < min ? m.sentAt : min), null)
    await db
      .update(listings)
      .set({ status: "contacted", contactedAt: listing.contactedAt ?? first })
      .where(eq(listings.id, listingId))
  }

  if (ctx) {
    if (ctx.labelId || ctx.archive) {
      await ctx.gmail
        .post(`/threads/${threadId}/modify`, {
          addLabelIds: ctx.labelId ? [ctx.labelId] : [],
          removeLabelIds: ctx.archive ? ["INBOX"] : [],
        })
        .catch((e) => console.error("[gmail] label failed", e))
      await db.update(emailThreads).set({ labeled: true }).where(eq(emailThreads.id, threadId))
    }
    const full = await ctx.gmail.get<{ messages?: { id: string }[] }>(`/threads/${threadId}`, { format: "minimal" })
    ctx.enqueue((full.messages ?? []).map((m) => m.id))
  }
}

/** Manual link from the inbox: same follow-up as an automatic match. */
export async function linkThreadToListing(threadId: string, listingId: string, status: "auto" | "confirmed" = "confirmed") {
  await db
    .update(emailThreads)
    .set({ listingId, matchStatus: status })
    .where(eq(emailThreads.id, threadId))
  const gmailAccount = await getGmailAccount()
  if (!gmailAccount) return onThreadLinked(null, threadId, listingId)
  const gmail = await gmailClient(gmailAccount)
  const state = await getState()
  const settings = await db.query.appSettings.findFirst({ where: eq(appSettings.id, 1) })
  const pending: string[] = []
  await onThreadLinked(
    {
      gmail,
      myEmail: state.emailAddress ?? "",
      listings: [],
      knownContacts: new Set(),
      labelId: settings?.gmailLabel === false ? null : state.labelId,
      archive: settings?.gmailArchive ?? false,
      enqueue: (ids) => pending.push(...ids),
    },
    threadId,
    listingId
  )
  if (pending.length) {
    await db
      .update(gmailSyncState)
      .set({ pending: sql`(select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from jsonb_array_elements(${gmailSyncState.pending} || ${JSON.stringify(pending)}::jsonb) x)` })
      .where(eq(gmailSyncState.id, 1))
  }
}

/**
 * One sync pass: discover new message ids (initial search, Gmail history, or searches
 * for newly saved listings), then process a batch. Call repeatedly while `remaining > 0`.
 */
export async function syncGmail({ batch = BATCH } = {}): Promise<SyncResult> {
  const gmailAccount = await getGmailAccount()
  if (!gmailAccount) return { status: "not_connected" }

  const state = await getState()
  try {
    const gmail = await gmailClient(gmailAccount)
    const settings =
      (await db.query.appSettings.findFirst({ where: eq(appSettings.id, 1) })) ??
      (await db.insert(appSettings).values({ id: 1 }).returning())[0]
    const huntStart = settings.huntStartDate
      ? new Date(`${settings.huntStartDate}T00:00`)
      : new Date(Date.now() - 60 * 86_400_000)
    const after = `after:${gmailDate(huntStart)}`

    const profile = await gmail.get<{ emailAddress: string; historyId: string }>("/profile")
    const myEmail = profile.emailAddress.toLowerCase()
    const { listings: matchListings, knownContacts } = await loadMatchListings()

    const pending = new Set(state.pending)
    let historyId = state.historyId
    const discovered: string[] = []

    if (!historyId) {
      historyId = profile.historyId
      const domains = `from:(${LISTING_SITE_DOMAINS.join(" OR ")})`
      discovered.push(...(await searchIds(gmail, `${after} ${domains} -category:promotions -category:social`)))
    } else {
      try {
        let pageToken: string | undefined
        const startHistoryId: string = historyId
        do {
          const res: GmailHistoryResponse = await gmail.get<GmailHistoryResponse>("/history", {
            startHistoryId,
            historyTypes: "messageAdded",
            pageToken,
          })
          for (const h of res.history ?? []) discovered.push(...(h.messagesAdded ?? []).map((m) => m.message.id))
          pageToken = res.nextPageToken
          if (res.historyId) historyId = res.historyId
        } while (pageToken)
      } catch (error) {
        // History older than about a week expires; fall back to a search since the last sync.
        if (!(error instanceof GmailError && error.status === 404)) throw error
        const since = state.lastSyncAt ? new Date(state.lastSyncAt.getTime() - 86_400_000) : huntStart
        discovered.push(...(await searchIds(gmail, `after:${gmailDate(since)}`)))
        historyId = profile.historyId
      }
    }

    // Search past mail for listings saved since the last pass (the agent may have written first).
    const searched = new Set(state.searchedListingIds)
    const unsearched = matchListings.filter((l) => !searched.has(l.id))
    const terms = unsearched.flatMap(listingTerms)
    for (const q of batchQueries(after, terms)) discovered.push(...(await searchIds(gmail, q)))
    for (const l of unsearched) searched.add(l.id)

    if (discovered.length) {
      const stored = await db
        .select({ id: emailMessages.id })
        .from(emailMessages)
        .where(inArray(emailMessages.id, [...new Set(discovered)]))
      const storedIds = new Set(stored.map((s) => s.id))
      for (const id of discovered) if (!storedIds.has(id)) pending.add(id)
    }

    const labelId = settings.gmailLabel ? (state.labelId ?? (await ensureLabel(gmail))) : null
    const ctx: SyncContext = {
      gmail,
      myEmail,
      listings: matchListings,
      knownContacts,
      labelId,
      archive: settings.gmailArchive,
      enqueue: (ids) => ids.forEach((id) => pending.add(id)),
    }

    let processed = 0
    let linked = 0
    const queue = [...pending].slice(0, batch)
    for (let i = 0; i < queue.length; i += FETCH_CONCURRENCY) {
      const chunk = queue.slice(i, i + FETCH_CONCURRENCY)
      const raws = await Promise.all(
        chunk.map((id) =>
          gmail.get<GmailMessageRaw>(`/messages/${id}`, { format: "raw" }).catch((error) => {
            if (error instanceof GmailError && error.status === 404) return null
            throw error
          })
        )
      )
      for (const [j, raw] of raws.entries()) {
        pending.delete(chunk[j])
        if (!raw) continue
        const exists = await db.query.emailMessages.findFirst({ where: eq(emailMessages.id, raw.id), columns: { id: true } })
        if (exists) continue
        const outcome = await processMessage(ctx, raw)
        processed += 1
        if (outcome === "linked") linked += 1
      }
    }

    await db
      .update(gmailSyncState)
      .set({
        emailAddress: myEmail,
        historyId,
        labelId,
        pending: [...pending],
        searchedListingIds: [...searched],
        lastSyncAt: new Date(),
        lastError: null,
      })
      .where(eq(gmailSyncState.id, 1))

    return { status: "ok", processed, linked, remaining: pending.size }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error("[gmail] sync failed", error)
    await db.update(gmailSyncState).set({ lastError: message }).where(eq(gmailSyncState.id, 1))
    return { status: "error", error: message }
  }
}

/** Re-run matching for unmatched/suggested threads, e.g. after a new listing is saved. */
export async function rematchOpenThreads() {
  const { listings: matchListings } = await loadMatchListings()
  const open = await db
    .select()
    .from(emailThreads)
    .where(inArray(emailThreads.matchStatus, ["suggested", "unmatched"]))
  const linkedThreads: { threadId: string; listingId: string }[] = []
  for (const thread of open) {
    const messages = await db.select().from(emailMessages).where(eq(emailMessages.threadId, thread.id))
    const candidates = mergeCandidates(
      ...messages.map((m) =>
        scoreMessage(
          {
            subject: m.subject,
            text: m.text ?? "",
            urls: m.extracted?.urls ?? [],
            fromEmail: m.fromEmail,
            replyTo: m.replyTo,
            toEmails: [...m.toEmails, ...m.ccEmails],
          },
          matchListings
        )
      )
    )
    const decision = decideMatch(candidates)
    await db
      .update(emailThreads)
      .set({
        candidates,
        matchStatus: decision.status,
        listingId: decision.listingId,
        matchScore: decision.score,
        matchMethod: candidates[0]?.reasons[0] ?? null,
      })
      .where(eq(emailThreads.id, thread.id))
    if (decision.status === "auto") linkedThreads.push({ threadId: thread.id, listingId: decision.listingId })
  }
  for (const { threadId, listingId } of linkedThreads) await linkThreadToListing(threadId, listingId, "auto")
  return linkedThreads.length
}
