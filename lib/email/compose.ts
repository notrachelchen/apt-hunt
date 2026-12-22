import { randomBytes } from "node:crypto"

export type OutgoingEmail = {
  from: string
  to: string
  cc?: string[]
  subject: string
  body: string
  inReplyTo?: string | null
  references?: string | null
}

function encodeHeader(value: string) {
  // RFC 2047 encoded-word for non-ASCII subjects and names.
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`
}

function wrapBase64(data: string) {
  return (data.match(/.{1,76}/g) ?? []).join("\r\n")
}

export function replySubject(subject: string | null) {
  const s = (subject ?? "").trim()
  return /^re:/i.test(s) ? s : `Re: ${s}`.trim()
}

/** References chain for a reply: the parent's References plus the parent's Message-ID. */
export function replyReferences(parentReferences: string | null, parentMessageId: string | null) {
  const ids = [...(parentReferences?.match(/<[^>]+>/g) ?? []), ...(parentMessageId ? [parentMessageId] : [])]
  return [...new Set(ids)].join(" ") || null
}

/** Plain-text quote of the message being replied to, Gmail style. */
export function quoteMessage(text: string, from: string | null, sentAt: Date) {
  const date = sentAt.toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
  const quoted = text
    .trim()
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n")
  return `On ${date}, ${from ?? "they"} wrote:\n${quoted}`
}

export function buildMime(email: OutgoingEmail) {
  const domain = email.from.split("@")[1] ?? "apthunt.local"
  const headers = [
    `From: ${email.from}`,
    `To: ${email.to}`,
    ...(email.cc?.length ? [`Cc: ${email.cc.join(", ")}`] : []),
    `Subject: ${encodeHeader(email.subject)}`,
    `Message-ID: <${randomBytes(12).toString("hex")}@${domain}>`,
    ...(email.inReplyTo ? [`In-Reply-To: ${email.inReplyTo}`] : []),
    ...(email.references ? [`References: ${email.references}`] : []),
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
  ]
  const body = email.body.replace(/\r?\n/g, "\r\n")
  return `${headers.join("\r\n")}\r\n\r\n${wrapBase64(Buffer.from(body, "utf8").toString("base64"))}\r\n`
}
