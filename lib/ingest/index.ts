import * as cheerio from "cheerio"

import { addressFromStreetEasyPath, splitAddressUnit } from "@/lib/address/normalize"
import { adapterFor } from "@/lib/ingest/adapters"
import { draftFromText } from "@/lib/ingest/heuristics"
import { collectJsonLd, draftFromJsonLd, draftFromMeta } from "@/lib/ingest/structured"
import { fillGaps, type ListingDraft } from "@/lib/ingest/types"
import { canonicalizeUrl, listingIdFromUrl, sourceFromUrl } from "@/lib/ingest/url"

export type { ListingDraft } from "@/lib/ingest/types"

const MAX_TEXT = 40_000

/**
 * Turn a listing page into a draft. Priority: site adapter, then JSON-LD, then
 * Open Graph/meta tags, then text patterns. Each later source only fills gaps.
 */
export function extractListing({
  url,
  html,
  images = [],
}: {
  url: string
  html: string
  images?: string[]
}): ListingDraft {
  const source = sourceFromUrl(url)
  const $ = cheerio.load(html)

  const draft: ListingDraft = {
    source,
    sourceUrl: url,
    canonicalUrl: canonicalizeUrl(url),
  }
  fillGaps(draft, adapterFor(source)({ $, html, url }))
  fillGaps(draft, draftFromJsonLd(collectJsonLd($)))
  fillGaps(draft, draftFromMeta($))

  $("script, style, noscript, svg").remove()
  const bodyText = $("body").text().slice(0, MAX_TEXT)
  fillGaps(draft, draftFromText([draft.description ?? "", bodyText].join("\n")))

  if (images.length) fillGaps(draft, { photos: images })
  return finalizeDraft(draft)
}

/** Split a unit out of the address and clean up photo URLs. */
export function finalizeDraft(draft: ListingDraft): ListingDraft {
  if (draft.address) {
    const { street, unit } = splitAddressUnit(draft.address)
    draft.address = street
    draft.unit ??= unit
  }
  draft.photos = (draft.photos ?? [])
    .map((p) => p.trim())
    .filter((p) => /^https?:\/\//.test(p) && !/\.svg(\?|$)|logo|sprite|placeholder|avatar|icon/i.test(p))
  draft.photos = [...new Set(draft.photos)].slice(0, 40)
  if (draft.title) draft.title = draft.title.replace(/\s*\|\s*(StreetEasy|Zillow|RentHop|Apartments\.com|craigslist).*$/i, "")
  return draft
}

/** Minimal draft built from the URL alone, for sites that block server-side fetches. */
export function stubFromUrl(url: string): ListingDraft {
  const source = sourceFromUrl(url)
  const draft: ListingDraft = {
    source,
    sourceUrl: url,
    canonicalUrl: canonicalizeUrl(url),
    sourceListingId: listingIdFromUrl(url),
    needsCapture: true,
  }
  if (source === "streeteasy") {
    const fromPath = addressFromStreetEasyPath(new URL(url).pathname)
    if (fromPath) {
      draft.address = fromPath.street
      draft.unit = fromPath.unit
    }
  }
  return finalizeDraft(draft)
}

export type FetchResult = { ok: true; html: string; finalUrl: string } | { ok: false; reason: "blocked" | "error"; status?: number }

const BLOCK_MARKERS = /px-captcha|press (&amp;|&) hold|captcha-delivery|access to this page has been denied|are you a robot|cf-chl-|perimeterx/i

/** Best-effort server fetch. StreetEasy, Zillow and RentHop usually block this; use the extension for them. */
export async function fetchListingPage(url: string): Promise<FetchResult> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "en-US,en;q=0.9",
      },
    })
    const html = await res.text()
    if (res.status === 403 || res.status === 429 || BLOCK_MARKERS.test(html.slice(0, 20_000))) {
      return { ok: false, reason: "blocked", status: res.status }
    }
    if (!res.ok) return { ok: false, reason: "error", status: res.status }
    return { ok: true, html, finalUrl: res.url || url }
  } catch {
    return { ok: false, reason: "error" }
  }
}
