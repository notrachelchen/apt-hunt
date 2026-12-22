import { findAddressMention, normalizeText, normalizeUnit, ordinal } from "@/lib/address/normalize"
import type { MatchCandidate } from "@/lib/db/schema"
import { canonicalizeUrl, listingIdFromUrl, sourceFromUrl } from "@/lib/ingest/url"

export type MatchListing = {
  id: string
  addrKey: string | null
  unit: string | null
  canonicalUrl: string | null
  source: string
  sourceListingId: string | null
  contactEmails: string[]
  grossRent: number | null
  active: boolean
}

export type MatchMessage = {
  subject: string | null
  text: string
  urls: string[]
  fromEmail: string | null
  replyTo: string | null
  toEmails: string[]
}

export const AUTO_LINK_SCORE = 80
export const AUTO_LINK_LEAD = 15
export const SUGGEST_SCORE = 50

/**
 * Score how likely a message is about each listing:
 * listing URL/ID 95 · same building + unit 90 · whole-building listing 85 ·
 * agent linked to exactly one listing 70 · same building, unit unknown 60 ·
 * agent on several listings 50 · price mentioned +10.
 */
export function scoreMessage(message: MatchMessage, listings: MatchListing[]): MatchCandidate[] {
  const normalized = normalizeText(`${message.subject ?? ""}\n${message.text}`)
  const urlKeys = message.urls.map((u) => ({
    canonical: canonicalizeUrl(u),
    source: sourceFromUrl(u),
    id: listingIdFromUrl(u),
  }))
  const participants = [message.fromEmail, message.replyTo, ...message.toEmails].filter(Boolean) as string[]
  const listingsPerAgent = new Map<string, number>()
  for (const l of listings.filter((l) => l.active)) {
    for (const email of l.contactEmails) listingsPerAgent.set(email, (listingsPerAgent.get(email) ?? 0) + 1)
  }

  const candidates: MatchCandidate[] = []
  for (const listing of listings) {
    const reasons: string[] = []
    let score = 0
    const bump = (value: number, reason: string) => {
      if (value > score) score = value
      reasons.push(reason)
    }

    if (
      urlKeys.some(
        (u) =>
          (listing.canonicalUrl && u.canonical === listing.canonicalUrl) ||
          (listing.sourceListingId && u.id === listing.sourceListingId && u.source === listing.source)
      )
    ) {
      bump(95, "Links to this listing")
    }

    if (listing.addrKey) {
      const mention = findAddressMention(normalized, listing.addrKey)
      if (mention) {
        const unit = normalizeUnit(listing.unit)
        if (!unit) bump(85, "Mentions the address")
        else if (mention.unit === unit) bump(90, "Mentions the address and unit")
        else if (mention.unit) bump(40, `Same building, different unit (#${mention.unit.toUpperCase()})`)
        else bump(60, "Mentions the building")
      }
    }

    const agent = participants.find((p) => listing.contactEmails.includes(p))
    if (agent) bump((listingsPerAgent.get(agent) ?? 0) <= 1 ? 70 : 50, "From this listing's agent")

    if (score > 0 && listing.grossRent) {
      const price = listing.grossRent.toLocaleString("en-US")
      if (new RegExp(`\\$\\s?${price.replace(",", ",?")}\\b`).test(`${message.subject ?? ""} ${message.text}`)) {
        score = Math.min(100, score + 10)
        reasons.push("Mentions the price")
      }
    }

    if (score > 0) candidates.push({ listingId: listing.id, score, reasons })
  }
  return candidates.sort((a, b) => b.score - a.score)
}

/** Keep the best score per listing across several messages in a thread. */
export function mergeCandidates(...lists: MatchCandidate[][]): MatchCandidate[] {
  const best = new Map<string, MatchCandidate>()
  for (const c of lists.flat()) {
    const existing = best.get(c.listingId)
    if (!existing || c.score > existing.score) {
      best.set(c.listingId, { ...c, reasons: [...new Set([...(existing?.reasons ?? []), ...c.reasons])] })
    } else {
      existing.reasons = [...new Set([...existing.reasons, ...c.reasons])]
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score)
}

export function decideMatch(candidates: MatchCandidate[]):
  | { status: "auto"; listingId: string; score: number }
  | { status: "suggested" | "unmatched"; listingId: null; score: number | null } {
  const [top, second] = candidates
  if (!top) return { status: "unmatched", listingId: null, score: null }
  if (top.score >= AUTO_LINK_SCORE && (!second || top.score - second.score >= AUTO_LINK_LEAD)) {
    return { status: "auto", listingId: top.listingId, score: top.score }
  }
  if (top.score >= SUGGEST_SCORE) return { status: "suggested", listingId: null, score: top.score }
  return { status: "unmatched", listingId: null, score: top.score }
}

export const LISTING_SITE_DOMAINS = [
  "streeteasy.com",
  "zillow.com",
  "renthop.com",
  "apartments.com",
  "craigslist.org",
  "hotpads.com",
  "trulia.com",
  "listingsproject.com",
  "rent.com",
  "zumper.com",
  "furnishedfinder.com",
]

export function isListingSiteEmail(email: string | null) {
  if (!email) return false
  const domain = email.split("@")[1] ?? ""
  return LISTING_SITE_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`))
}

/** Gmail search phrases for an address key: "245 e 13 st" -> "245 east 13th", "245 e 13th"... */
export function addressSearchPhrases(addrKey: string): string[] {
  const [house, ...rest] = addrKey.split(" ")
  const streetTokens = rest.filter((t) => !["st", "ave", "pl", "blvd", "rd", "dr", "pkwy", "ln", "ct", "ter"].includes(t))
  if (!streetTokens.length) return [`"${addrKey}"`]
  const dirWords: Record<string, string[]> = { e: ["east", "e"], w: ["west", "w"], n: ["north", "n"], s: ["south", "s"] }
  const variants = (t: string) => dirWords[t] ?? (/^\d+$/.test(t) ? [ordinal(t), t] : [t])
  let phrases = [house]
  for (const token of streetTokens.slice(0, 2)) {
    phrases = phrases.flatMap((p) => variants(token).map((v) => `${p} ${v}`))
  }
  return phrases.slice(0, 4).map((p) => `"${p}"`)
}
