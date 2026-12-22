import "server-only"

import { asc, eq } from "drizzle-orm"

import { db } from "@/lib/db"
import { listings, photos } from "@/lib/db/schema"

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
}

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, { ...init, headers: { ...CORS, ...init?.headers } })
}

export function preflight() {
  return new Response(null, { status: 204, headers: CORS })
}

/** Compact listing shape the extension popup shows. */
export async function extensionListing(id: string, origin: string) {
  const listing = await db.query.listings.findFirst({ where: eq(listings.id, id) })
  if (!listing) return null
  const [photo] = await db.select().from(photos).where(eq(photos.listingId, id)).orderBy(asc(photos.position)).limit(1)
  return {
    id: listing.id,
    url: `${origin}/listings/${listing.id}`,
    address: listing.address,
    unit: listing.unit,
    neighborhood: listing.neighborhood,
    grossRent: listing.grossRent,
    netEffectiveRent: listing.netEffectiveRent,
    beds: listing.beds,
    baths: listing.baths,
    sqft: listing.sqft,
    status: listing.status,
    photo: photo ? (photo.blobUrl ?? photo.sourceUrl) : null,
  }
}
