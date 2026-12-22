import EmailReplyParser from "email-reply-parser"
import PostalMime from "postal-mime"
import sanitizeHtml from "sanitize-html"

import { unwrapTrackingUrl } from "@/lib/ingest/url"

export type ParsedEmail = {
  rfcMessageId: string | null
  inReplyTo: string | null
  references: string | null
  fromName: string | null
  fromEmail: string | null
  replyTo: string | null
  toEmails: string[]
  ccEmails: string[]
  subject: string | null
  sentAt: Date | null
  text: string
  html: string | null
  cleanText: string
  urls: string[]
}

type Address = { name?: string; address?: string; group?: Address[] }

function flatten(addresses: Address[] | undefined): Address[] {
  return (addresses ?? []).flatMap((a) => (a.group ? flatten(a.group) : [a]))
}

function emails(addresses: Address[] | undefined) {
  return flatten(addresses)
    .map((a) => a.address?.toLowerCase())
    .filter((a): a is string => Boolean(a))
}

export function htmlToText(html: string) {
  return sanitizeHtml(
    html
      .replace(/<(br|\/p|\/div|\/tr|\/h\d|\/li)[^>]*>/gi, "\n")
      .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, ""),
    { allowedTags: [], allowedAttributes: {} }
  )
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Email HTML made safe to show in a sandboxed iframe: no scripts, forms or event handlers. */
export function sanitizeEmailHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "center", "font", "span", "style"]),
    allowedAttributes: {
      "*": ["style", "align", "width", "height", "bgcolor", "color", "class"],
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "width", "height", "style"],
      td: ["colspan", "rowspan", "valign", "align", "width", "style", "bgcolor"],
      table: ["cellpadding", "cellspacing", "border", "width", "style", "bgcolor"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel", "cid"],
    allowVulnerableTags: true,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noreferrer noopener" }),
    },
  })
}

const QUOTE_MARKERS = [
  /^-{2,}\s*Original Message\s*-{2,}/im,
  /^On .{5,200}(wrote|écrit):\s*$/im,
  /^From:\s.+\n(Sent|Date):\s/im,
  /^_{10,}\s*$/m,
  /^Sent from my (iPhone|iPad|Android|phone)/im,
]

/** Just the new text of a message: drops quoted history, signatures and forwarded headers. */
export function extractReplyText(text: string) {
  let visible = new EmailReplyParser().read(text).getVisibleText().trim()
  for (const marker of QUOTE_MARKERS) {
    const match = visible.match(marker)
    if (match?.index !== undefined && match.index > 0) visible = visible.slice(0, match.index).trim()
  }
  return visible.replace(/\n{3,}/g, "\n\n")
}

function collectUrls(text: string, html: string | null) {
  const urls = new Set<string>()
  if (html) for (const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) urls.add(m[1].replace(/&amp;/g, "&"))
  for (const m of text.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) urls.add(m[0])
  return [...urls].filter((u) => /^https?:/i.test(u)).map(unwrapTrackingUrl)
}

export async function parseRawEmail(raw: Buffer | string): Promise<ParsedEmail> {
  const email = await PostalMime.parse(raw)
  const header = (name: string) => email.headers.find((h) => h.key === name.toLowerCase())?.value ?? null
  const html = email.html ?? null
  const text = email.text?.trim() || (html ? htmlToText(html) : "")
  const from = email.from as Address | undefined
  const replyTo = emails(email.replyTo as Address[] | undefined)[0] ?? null

  return {
    rfcMessageId: email.messageId ?? header("message-id"),
    inReplyTo: email.inReplyTo ?? header("in-reply-to"),
    references: email.references ?? header("references"),
    fromName: from?.name || null,
    fromEmail: from?.address?.toLowerCase() ?? null,
    replyTo,
    toEmails: emails(email.to as Address[] | undefined),
    ccEmails: emails(email.cc as Address[] | undefined),
    subject: email.subject ?? null,
    sentAt: email.date ? new Date(email.date) : null,
    text,
    html,
    cleanText: extractReplyText(text),
    urls: collectUrls(text, html),
  }
}
