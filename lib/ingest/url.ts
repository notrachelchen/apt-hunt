import type { ListingSource } from "@/lib/listing-fields"

const SOURCE_HOSTS: [RegExp, ListingSource][] = [
  [/(^|\.)streeteasy\.com$/, "streeteasy"],
  [/(^|\.)zillow\.com$/, "zillow"],
  [/(^|\.)renthop\.com$/, "renthop"],
  [/(^|\.)apartments\.com$/, "apartments"],
  [/(^|\.)craigslist\.org$/, "craigslist"],
  [/(^|\.)listingsproject\.com$/, "listingsproject"],
  [/(^|\.)facebook\.com$/, "facebook"],
]

export function sourceFromUrl(url: string): ListingSource {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return SOURCE_HOSTS.find(([pattern]) => pattern.test(host))?.[1] ?? "other"
  } catch {
    return "other"
  }
}

/** Query parameters that identify a listing and must survive canonicalization. */
const KEEP_PARAMS: Partial<Record<ListingSource, string[]>> = {
  other: ["id", "listing", "listingid", "pid"],
}

export function canonicalizeUrl(input: string): string | null {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return null
  }
  if (!/^https?:$/.test(url.protocol)) return null
  const source = sourceFromUrl(url.href)
  const keep = KEEP_PARAMS[source] ?? []
  const params = new URLSearchParams()
  for (const [k, v] of url.searchParams) if (keep.includes(k.toLowerCase())) params.set(k.toLowerCase(), v)
  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "")
  const path = url.pathname.replace(/\/+$/, "") || "/"
  const query = params.toString()
  return `https://${host}${path}${query ? `?${query}` : ""}`
}

/** Listing identifiers embedded in URLs, used to dedupe and to match emails. */
export function listingIdFromUrl(url: string): string | null {
  const source = sourceFromUrl(url)
  let path: string
  try {
    path = new URL(url).pathname
  } catch {
    return null
  }
  switch (source) {
    case "streeteasy":
      return path.match(/\/rental\/(\d+)/)?.[1] ?? null
    case "zillow":
      return path.match(/(\d+)_zpid/)?.[1] ?? null
    case "craigslist":
      return path.match(/\/(\d{8,})\.html/)?.[1] ?? null
    case "renthop":
      return path.match(/\/listings\/[^/]+\/[^/]+\/(\d+)/)?.[1] ?? path.match(/\/(\d{6,})$/)?.[1] ?? null
    case "facebook":
      return path.match(/\/marketplace\/item\/(\d+)/)?.[1] ?? null
    default:
      return null
  }
}

/** Unwrap common email click-tracking redirects to the real destination URL. */
export function unwrapTrackingUrl(input: string): string {
  try {
    const url = new URL(input)
    for (const key of ["url", "u", "redirect", "target", "dest", "destination", "q"]) {
      const value = url.searchParams.get(key)
      if (value && /^https?:\/\//i.test(value)) return unwrapTrackingUrl(value)
    }
    return input
  } catch {
    return input
  }
}
