import type { CheerioAPI } from "cheerio"

import { addressFromStreetEasyPath, splitAddressUnit } from "@/lib/address/normalize"
import { scriptJson } from "@/lib/ingest/structured"
import { plausibleRent, toInt, toNumber, type ListingDraft } from "@/lib/ingest/types"
import { listingIdFromUrl } from "@/lib/ingest/url"
import type { ListingSource } from "@/lib/listing-fields"

type AdapterInput = { $: CheerioAPI; html: string; url: string }
type Adapter = (input: AdapterInput) => ListingDraft

/**
 * Find `"key": value` in page HTML, including JSON that is string-escaped inside
 * React Server Component payloads (`\"key\":value`).
 */
function sniff(html: string, key: string): string | null {
  const pattern = new RegExp(`\\\\?"${key}\\\\?"\\s*:\\s*(\\\\?"([^"\\\\]{1,200})\\\\?"|(-?\\d+(?:\\.\\d+)?)|true|false)`)
  const match = html.match(pattern)
  if (!match) return null
  return match[2] ?? match[3] ?? (match[1] === "true" || match[1] === "false" ? match[1] : null)
}

function sniffNumber(html: string, ...keys: string[]) {
  for (const key of keys) {
    const value = toNumber(sniff(html, key))
    if (value != null) return value
  }
  return null
}

const streeteasy: Adapter = ({ $, html, url }) => {
  const d: ListingDraft = { source: "streeteasy", sourceListingId: listingIdFromUrl(url) }

  // og:title: "245 East 13th Street #4B in East Village, Manhattan | StreetEasy"
  const ogTitle = $('meta[property="og:title"]').attr("content") ?? $("title").text()
  const titleMatch = ogTitle.match(/^(.+?)\s+in\s+([^,|]+)(?:,\s*([^|]+?))?\s*(?:\||$)/)
  if (titleMatch) {
    const { street, unit } = splitAddressUnit(titleMatch[1])
    d.address = street
    d.unit = unit
    d.neighborhood = titleMatch[2].trim()
    d.borough = titleMatch[3]?.trim() ?? null
  }
  const h1 = $("h1").first().text().trim()
  if (!d.address && /^\d/.test(h1)) {
    const { street, unit } = splitAddressUnit(h1)
    d.address = street
    d.unit = unit
  }
  if (!d.address) {
    const fromPath = addressFromStreetEasyPath(new URL(url).pathname)
    if (fromPath) {
      d.address = fromPath.street
      d.unit = fromPath.unit
    }
  }

  d.grossRent = plausibleRent(sniffNumber(html, "price", "rentPrice", "grossRent"))
  d.netEffectiveRent = plausibleRent(sniffNumber(html, "netEffectivePrice", "netEffectiveRent"))
  d.beds = sniffNumber(html, "bedroomCount", "bedrooms", "numberOfBedrooms")
  const fullBaths = sniffNumber(html, "fullBathroomCount", "bathroomCount", "bathrooms")
  const halfBaths = sniffNumber(html, "halfBathroomCount") ?? 0
  if (fullBaths != null) d.baths = fullBaths + halfBaths * 0.5
  d.sqft = toInt(sniffNumber(html, "livingAreaSize", "sqft", "squareFeet"))
  d.leaseMonths = toInt(sniffNumber(html, "leaseTermMonths", "leaseTerm"))
  const monthsFree = sniffNumber(html, "monthsFree")
  if (monthsFree) d.concession = `${monthsFree} mo free${d.leaseMonths ? ` on ${d.leaseMonths}-mo lease` : ""}`
  if (sniff(html, "noFee") === "true") d.brokerFeePayer = "none"
  d.lat = sniffNumber(html, "latitude")
  d.lng = sniffNumber(html, "longitude")
  d.zip = sniff(html, "zipCode") ?? sniff(html, "zipcode")
  d.sourceListingId ??= sniff(html, "rentalId") ?? sniff(html, "listingId")
  const available = sniff(html, "availableAt") ?? sniff(html, "availableDate")
  if (available && /^\d{4}-\d{2}-\d{2}/.test(available)) d.availableDate = available.slice(0, 10)

  // Listing photos are served from Zillow's CDN; keep one size per photo.
  const seen = new Set<string>()
  const photos: string[] = []
  for (const match of html.matchAll(/https:\/\/photos\.zillowstatic\.com\/fp\/([a-f0-9]{16,})-[a-z0-9_]+\.(?:jpg|jpeg|webp)/gi)) {
    if (seen.has(match[1])) continue
    seen.add(match[1])
    photos.push(match[0])
  }
  if (photos.length) d.photos = photos.slice(0, 40)
  return d
}

type ZillowProperty = {
  zpid?: number
  price?: number
  bedrooms?: number
  bathrooms?: number
  livingArea?: number
  latitude?: number
  longitude?: number
  description?: string
  address?: { streetAddress?: string; zipcode?: string }
  originalPhotos?: { mixedSources?: { jpeg?: { url: string }[] } }[]
}

const zillow: Adapter = ({ $, url }) => {
  const d: ListingDraft = { source: "zillow", sourceListingId: listingIdFromUrl(url) }
  const next = scriptJson($, "#__NEXT_DATA__") as {
    props?: { pageProps?: { componentProps?: { gdpClientCache?: string } } }
  } | null
  const cacheString = next?.props?.pageProps?.componentProps?.gdpClientCache
  if (!cacheString) return d
  let property: ZillowProperty | undefined
  try {
    const cache = JSON.parse(cacheString) as Record<string, { property?: ZillowProperty }>
    property = Object.values(cache)[0]?.property
  } catch {
    return d
  }
  if (!property) return d
  const { street, unit } = splitAddressUnit(property.address?.streetAddress ?? "")
  d.address = street || null
  d.unit = unit
  d.zip = property.address?.zipcode ?? null
  d.grossRent = plausibleRent(property.price)
  d.beds = property.bedrooms ?? null
  d.baths = property.bathrooms ?? null
  d.sqft = toInt(property.livingArea)
  d.lat = property.latitude ?? null
  d.lng = property.longitude ?? null
  d.description = property.description ?? null
  d.sourceListingId ??= property.zpid ? String(property.zpid) : null
  d.photos = (property.originalPhotos ?? [])
    .map((p) => p.mixedSources?.jpeg?.at(-1)?.url)
    .filter((u): u is string => Boolean(u))
  return d
}

const craigslist: Adapter = ({ $, url }) => {
  const d: ListingDraft = { source: "craigslist", sourceListingId: listingIdFromUrl(url) }
  d.title = $("#titletextonly").text().trim() || null
  d.grossRent = plausibleRent($(".price").first().text())
  const map = $("#map")
  d.lat = toNumber(map.attr("data-latitude"))
  d.lng = toNumber(map.attr("data-longitude"))
  const mapAddress = $(".mapaddress").first().text().trim()
  if (/^\d/.test(mapAddress)) {
    const { street, unit } = splitAddressUnit(mapAddress)
    d.address = street
    d.unit = unit
  }
  d.description = $("#postingbody").text().replace("QR Code Link to This Post", "").trim() || null

  const attrs = $(".attrgroup span, .attrgroup .attr")
    .map((_, el) => $(el).text().trim().toLowerCase())
    .get()
  for (const attr of attrs) {
    const brba = attr.match(/(\d+)br\s*\/\s*(\d+(?:\.\d)?)ba/)
    if (brba) {
      d.beds = toNumber(brba[1])
      d.baths = toNumber(brba[2])
    }
    const ft = attr.match(/(\d+)\s*ft2/)
    if (ft) d.sqft = toInt(ft[1])
    if (attr.includes("w/d in unit")) d.laundry = "in_unit"
    if (attr.includes("laundry in bldg") || attr.includes("laundry on site")) d.laundry ??= "in_building"
    if (attr.includes("no laundry")) d.laundry ??= "none"
    if (attr.includes("cats are ok") && attr.includes("dogs are ok")) d.pets = "cats_dogs"
    if (attr.startsWith("available")) {
      const date = new Date(`${attr.replace(/^available\s*/, "")} ${new Date().getFullYear()}`)
      if (!Number.isNaN(date.getTime())) d.availableDate = date.toISOString().slice(0, 10)
    }
  }
  if (attrs.some((a) => a.includes("cats are ok")) && attrs.some((a) => a.includes("dogs are ok"))) d.pets = "cats_dogs"
  else if (attrs.some((a) => a.includes("cats are ok"))) d.pets = "cats"

  d.photos = $("#thumbs a, .gallery .swipe img, .slide img")
    .map((_, el) => $(el).attr("href") ?? $(el).attr("src"))
    .get()
    .filter((u) => u && /images\.craigslist\.org/.test(u))
  return d
}

const generic: Adapter = ({ url }) => ({ sourceListingId: listingIdFromUrl(url) })

export const ADAPTERS: Partial<Record<ListingSource, Adapter>> = {
  streeteasy,
  zillow,
  craigslist,
}

export function adapterFor(source: ListingSource): Adapter {
  return ADAPTERS[source] ?? generic
}
