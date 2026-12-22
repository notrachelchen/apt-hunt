import "server-only"

import { desc, eq } from "drizzle-orm"

import { db } from "@/lib/db"
import { emailMessages, emailThreads, gmailSyncState } from "@/lib/db/schema"
import { buildMime, quoteMessage, replyReferences, replySubject } from "@/lib/email/compose"
import { base64UrlDecode, base64UrlEncode, getGmailAccount, gmailClient, type GmailMessageRaw } from "@/lib/email/gmail"
import { parseRawEmail, sanitizeEmailHtml } from "@/lib/email/parse"

/**
 * Reply inside an existing Gmail thread. Goes to the latest incoming message's
 * Reply-To (StreetEasy relays) or sender, with threading headers so Gmail and the
 * agent's mail client keep it in the same conversation.
 */
export async function sendReply(threadId: string, body: string, { includeQuote = true } = {}) {
  const gmailAccount = await getGmailAccount()
  if (!gmailAccount) throw new Error("Connect Gmail in Settings first.")
  const gmail = await gmailClient(gmailAccount)

  const thread = await db.query.emailThreads.findFirst({ where: eq(emailThreads.id, threadId) })
  if (!thread) throw new Error("Thread not found")
  const messages = await db
    .select()
    .from(emailMessages)
    .where(eq(emailMessages.threadId, threadId))
    .orderBy(desc(emailMessages.sentAt))
  const parent = messages.find((m) => m.direction === "in") ?? messages[0]
  if (!parent) throw new Error("Nothing to reply to")

  const state = await db.query.gmailSyncState.findFirst({ where: eq(gmailSyncState.id, 1) })
  const from = state?.emailAddress ?? (await gmail.get<{ emailAddress: string }>("/profile")).emailAddress
  const to = parent.direction === "in" ? (parent.replyTo ?? parent.fromEmail) : parent.toEmails[0]
  if (!to) throw new Error("No recipient address on this thread")

  const quote = includeQuote && parent.cleanText ? `\n\n${quoteMessage(parent.cleanText, parent.fromName ?? parent.fromEmail, parent.sentAt)}` : ""
  const mime = buildMime({
    from,
    to,
    subject: replySubject(parent.subject ?? thread.subject),
    body: `${body.trim()}${quote}`,
    inReplyTo: parent.rfcMessageId,
    references: replyReferences(parent.references, parent.rfcMessageId),
  })

  const sent = await gmail.post<{ id: string; threadId: string }>("/messages/send", {
    raw: base64UrlEncode(mime),
    threadId,
  })
  await storeSentMessage(gmail, sent.id)
  return sent
}

async function storeSentMessage(gmail: Awaited<ReturnType<typeof gmailClient>>, id: string) {
  const message = await gmail.get<GmailMessageRaw>(`/messages/${id}`, { format: "raw" })
  if (!message.raw) return
  const parsed = await parseRawEmail(base64UrlDecode(message.raw))
  const sentAt = parsed.sentAt ?? new Date()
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
      direction: "out",
      snippet: message.snippet ?? null,
      text: parsed.text,
      html: parsed.html ? sanitizeEmailHtml(parsed.html) : null,
      cleanText: parsed.cleanText,
      extracted: { urls: parsed.urls.slice(0, 50), addresses: [] },
      labelIds: message.labelIds ?? [],
    })
    .onConflictDoNothing()
  await db
    .update(emailThreads)
    .set({ lastMessageAt: sentAt, snippet: message.snippet ?? null, unread: false })
    .where(eq(emailThreads.id, message.threadId))
}

/** Clear UNREAD on the whole thread, in Gmail and locally. */
export async function markThreadRead(threadId: string) {
  await db.update(emailThreads).set({ unread: false }).where(eq(emailThreads.id, threadId))
  const gmailAccount = await getGmailAccount()
  if (!gmailAccount) return
  const gmail = await gmailClient(gmailAccount)
  await gmail.post(`/threads/${threadId}/modify`, { removeLabelIds: ["UNREAD"] })
}
