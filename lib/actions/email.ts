"use server"

import { eq } from "drizzle-orm"
import { refresh } from "next/cache"
import { z } from "zod"

import type { ActionResult } from "@/lib/actions/listings"
import { db } from "@/lib/db"
import { appSettings, emailThreads, gmailSyncState } from "@/lib/db/schema"
import { markThreadRead, sendReply } from "@/lib/email/send"
import { linkThreadToListing, rematchOpenThreads, syncGmail, type SyncResult } from "@/lib/email/sync"
import { requireUser } from "@/lib/session"

const MAX_PASSES = 4

/** Sync a few batches (enough for normal use; a big first sync continues on the next call). */
export async function syncNow(): Promise<SyncResult> {
  await requireUser()
  let result: SyncResult = await syncGmail()
  let passes = 1
  let total = result.status === "ok" ? result.processed : 0
  while (result.status === "ok" && result.remaining > 0 && passes < MAX_PASSES) {
    result = await syncGmail()
    passes += 1
    if (result.status === "ok") total += result.processed
  }
  if (result.status === "ok") result = { ...result, processed: total }
  if (total > 0) refresh()
  return result
}

export async function linkThread(threadId: string, listingId: string): Promise<ActionResult> {
  await requireUser()
  await linkThreadToListing(threadId, listingId)
  refresh()
  return { ok: true, data: undefined }
}

export async function unlinkThread(threadId: string): Promise<ActionResult> {
  await requireUser()
  await db.update(emailThreads).set({ listingId: null, matchStatus: "unmatched" }).where(eq(emailThreads.id, threadId))
  refresh()
  return { ok: true, data: undefined }
}

export async function ignoreThread(threadId: string): Promise<ActionResult> {
  await requireUser()
  await db.update(emailThreads).set({ listingId: null, matchStatus: "ignored", unread: false }).where(eq(emailThreads.id, threadId))
  refresh()
  return { ok: true, data: undefined }
}

export async function markRead(threadId: string): Promise<ActionResult> {
  await requireUser()
  try {
    await markThreadRead(threadId)
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't mark as read" }
  }
  refresh()
  return { ok: true, data: undefined }
}

export async function reply(threadId: string, body: string, includeQuote = true): Promise<ActionResult> {
  await requireUser()
  if (!body.trim()) return { ok: false, error: "Write a message first." }
  try {
    await sendReply(threadId, body, { includeQuote })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't send" }
  }
  refresh()
  return { ok: true, data: undefined }
}

const gmailSettingsSchema = z.object({
  huntStartDate: z.iso.date().nullable().optional(),
  gmailLabel: z.boolean().optional(),
  gmailArchive: z.boolean().optional(),
})

export async function updateGmailSettings(input: z.input<typeof gmailSettingsSchema>): Promise<ActionResult> {
  await requireUser()
  const parsed = gmailSettingsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
  await db.insert(appSettings).values({ id: 1, ...parsed.data }).onConflictDoUpdate({ target: appSettings.id, set: parsed.data })
  if (parsed.data.huntStartDate !== undefined) {
    // Re-run the initial search from the new start date on the next sync.
    await db.update(gmailSyncState).set({ historyId: null, searchedListingIds: [] }).where(eq(gmailSyncState.id, 1))
  }
  refresh()
  return { ok: true, data: undefined }
}

export async function rematch(): Promise<ActionResult<{ linked: number }>> {
  await requireUser()
  const linked = await rematchOpenThreads()
  refresh()
  return { ok: true, data: { linked } }
}
