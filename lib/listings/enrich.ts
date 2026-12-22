import "server-only"

import { put } from "@vercel/blob"
import { and, asc, eq, isNull } from "drizzle-orm"

import { geocode } from "@/lib/address/geosearch"
import { db } from "@/lib/db"
import { listings, photos, type Listing } from "@/lib/db/schema"
import { refreshBuildingHealth } from "@/lib/nyc/health"
import { computeCommutesForListing } from "@/lib/commute"
import { nearbyStations } from "@/lib/commute/stations"

/**
 * Background work after a listing is saved or its address changes. Each step is
 * independent and skips itself when its inputs or credentials are missing.
 */
export async function enrichListing(listingId: string) {
  const steps: [string, () => Promise<unknown>][] = [
    ["geocode", () => geocodeListing(listingId)],
    ["stations", () => updateNearbyStations(listingId)],
    ["photos", () => copyPhotosToBlob(listingId)],
    ["commute", () => computeCommutesForListing(listingId)],
    ["building", () => refreshBuildingHealthFor(listingId)],
  ]
  for (const [name, step] of steps) {
    try {
      await step()
    } catch (error) {
      console.error(`[enrich] ${name} failed for ${listingId}`, error)
    }
  }
}

async function getListing(id: string): Promise<Listing | undefined> {
  return db.query.listings.findFirst({ where: eq(listings.id, id) })
}

export async function geocodeListing(listingId: string) {
  const listing = await getListing(listingId)
  if (!listing?.address) return
  const userSetCoords = listing.fieldSources.lat === "user" || listing.fieldSources.lng === "user"
  if (listing.bbl && listing.lat != null) return

  const query = [listing.address, listing.borough ?? listing.zip ?? "New York"].filter(Boolean).join(", ")
  const result = await geocode(query)
  if (!result) return

  await db
    .update(listings)
    .set({
      lat: userSetCoords ? listing.lat : (listing.lat ?? result.lat),
      lng: userSetCoords ? listing.lng : (listing.lng ?? result.lng),
      bbl: result.bbl,
      bin: result.bin,
      borough: listing.borough ?? result.borough,
      neighborhood: listing.neighborhood ?? result.neighborhood,
      zip: listing.zip ?? result.zip,
    })
    .where(eq(listings.id, listingId))
}

async function updateNearbyStations(listingId: string) {
  const listing = await getListing(listingId)
  if (listing?.lat == null || listing.lng == null) return
  await db
    .update(listings)
    .set({ nearbyStations: nearbyStations(listing.lat, listing.lng) })
    .where(eq(listings.id, listingId))
}

/** Listing sites remove photos when a listing comes down; keep our own copy. */
export async function copyPhotosToBlob(listingId: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return
  const pending = await db
    .select()
    .from(photos)
    .where(and(eq(photos.listingId, listingId), isNull(photos.blobUrl)))
    .orderBy(asc(photos.position))
    .limit(30)

  for (const photo of pending) {
    try {
      const res = await fetch(photo.sourceUrl, {
        signal: AbortSignal.timeout(15_000),
        headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
      })
      const type = res.headers.get("content-type") ?? ""
      if (!res.ok || !type.startsWith("image/")) continue
      const ext = type.split("/")[1]?.split(";")[0] ?? "jpg"
      const blob = await put(`listings/${listingId}/${photo.id}.${ext}`, await res.arrayBuffer(), {
        access: "public",
        addRandomSuffix: true,
        contentType: type,
      })
      await db.update(photos).set({ blobUrl: blob.url }).where(eq(photos.id, photo.id))
    } catch (error) {
      console.error(`[enrich] photo ${photo.id} copy failed`, error)
    }
  }
}

async function refreshBuildingHealthFor(listingId: string) {
  const listing = await getListing(listingId)
  if (listing?.bbl) await refreshBuildingHealth(listing.bbl, listing.bin)
}
