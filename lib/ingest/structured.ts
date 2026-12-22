import type { CheerioAPI } from "cheerio"

import { plausibleRent, toInt, toNumber, type ListingDraft } from "@/lib/ingest/types"

type JsonLdNode = Record<string, unknown>

const RESIDENCE_TYPES = new Set([
  "apartment",
  "residence",
  "singlefamilyresidence",
  "house",
  "accommodation",
  "apartmentcomplex",
  "realestatelisting",
  "product",
  "offer",
  "place",
  "suite",
  "room",
])

export function collectJsonLd($: CheerioAPI): JsonLdNode[] {
  const nodes: JsonLdNode[] = []
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit)
    if (!value || typeof value !== "object") return
    const node = value as JsonLdNode
    nodes.push(node)
    if (node["@graph"]) visit(node["@graph"])
    for (const key of ["mainEntity", "itemOffered", "about", "containsPlace"]) {
      if (node[key]) visit(node[key])
    }
  }
  $('script[type="application/ld+json"]').each((_, el) => {
    const text = $(el).contents().text()
    try {
      visit(JSON.parse(text))
    } catch {
      // Some sites ship invalid JSON-LD; ignore it.
    }
  })
  return nodes
}

function types(node: JsonLdNode): string[] {
  const t = node["@type"]
  return (Array.isArray(t) ? t : [t]).filter(Boolean).map((x) => String(x).toLowerCase())
}

function str(value: unknown): string | null {
  if (value == null) return null
  if (typeof value === "string") return value.trim() || null
  if (typeof value === "number") return String(value)
  return null
}

function imagesFrom(value: unknown): string[] {
  if (!value) return []
  if (typeof value === "string") return [value]
  if (Array.isArray(value)) return value.flatMap(imagesFrom)
  if (typeof value === "object") {
    const obj = value as JsonLdNode
    return imagesFrom(obj.contentUrl ?? obj.url)
  }
  return []
}

function quantity(value: unknown): number | null {
  if (value && typeof value === "object") return toNumber((value as JsonLdNode).value)
  return toNumber(value)
}

export function draftFromJsonLd(nodes: JsonLdNode[]): ListingDraft {
  const draft: ListingDraft = {}
  const relevant = nodes.filter((n) => types(n).some((t) => RESIDENCE_TYPES.has(t)))

  for (const node of relevant) {
    const address = node.address as JsonLdNode | string | undefined
    if (address && !draft.address) {
      if (typeof address === "string") draft.address = address
      else {
        draft.address = str(address.streetAddress)
        draft.zip ??= str(address.postalCode)
      }
    }
    const geo = node.geo as JsonLdNode | undefined
    if (geo && draft.lat == null) {
      draft.lat = toNumber(geo.latitude)
      draft.lng = toNumber(geo.longitude)
    }
    draft.title ??= str(node.name)
    draft.description ??= str(node.description)
    draft.beds ??= toNumber(node.numberOfBedrooms) ?? toNumber(node.numberOfRooms)
    draft.baths ??= toNumber(node.numberOfBathroomsTotal) ?? toNumber(node.numberOfFullBathrooms)
    draft.sqft ??= toInt(quantity(node.floorSize))

    const offers = (Array.isArray(node.offers) ? node.offers[0] : node.offers) as JsonLdNode | undefined
    if (offers) {
      const spec = offers.priceSpecification as JsonLdNode | undefined
      draft.grossRent ??= plausibleRent(offers.price ?? spec?.price)
    }
    if (types(node).includes("offer")) draft.grossRent ??= plausibleRent(node.price)

    const petsAllowed = node.petsAllowed
    if (petsAllowed === true || petsAllowed === "true") draft.pets ??= "cats_dogs"
    if (petsAllowed === false || petsAllowed === "false") draft.pets ??= "none"

    const props = [node.additionalProperty, node.amenityFeature].flat().filter(Boolean) as JsonLdNode[]
    for (const prop of props) {
      const name = String(prop.name ?? "").toLowerCase()
      if (/price|rent/.test(name)) draft.grossRent ??= plausibleRent(prop.value)
      if (/bedroom/.test(name)) draft.beds ??= toNumber(prop.value)
      if (/bath/.test(name)) draft.baths ??= toNumber(prop.value)
      if (/square|sq ?ft|size/.test(name)) draft.sqft ??= toInt(prop.value)
    }

    const images = imagesFrom(node.image ?? node.photo)
    if (images.length) draft.photos = [...new Set([...(draft.photos ?? []), ...images])]
  }
  return draft
}

export function draftFromMeta($: CheerioAPI): ListingDraft {
  const meta = (name: string) =>
    $(`meta[property="${name}"]`).attr("content")?.trim() ||
    $(`meta[name="${name}"]`).attr("content")?.trim() ||
    null

  const images = [
    ...$('meta[property="og:image"], meta[property="og:image:url"], meta[name="twitter:image"]')
      .map((_, el) => $(el).attr("content"))
      .get(),
  ].filter(Boolean)

  return {
    title: meta("og:title") ?? ($("title").first().text().trim() || null),
    description: meta("og:description") ?? meta("description"),
    lat: toNumber(meta("place:location:latitude") ?? meta("og:latitude")),
    lng: toNumber(meta("place:location:longitude") ?? meta("og:longitude")),
    address: meta("og:street-address"),
    zip: meta("og:postal-code"),
    photos: [...new Set(images)],
  }
}

/** Parse a JSON blob embedded in a <script> tag, e.g. Next.js __NEXT_DATA__. */
export function scriptJson($: CheerioAPI, selector: string): unknown {
  const text = $(selector).first().contents().text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
