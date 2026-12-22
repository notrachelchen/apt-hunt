import "server-only"

import { createHash } from "node:crypto"

import { and, eq, isNotNull, notInArray } from "drizzle-orm"

import { summarizeRoute, nextCommuteArrival, type RoutesApiRoute } from "@/lib/commute/summarize"
import { db } from "@/lib/db"
import { commutes, listings, places, type Listing, type Place } from "@/lib/db/schema"
import { INACTIVE_STATUSES } from "@/lib/listing-fields"

const ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"

const FIELD_MASK = [
  "routes.duration",
  "routes.distanceMeters",
  "routes.legs.steps.distanceMeters",
  "routes.legs.steps.staticDuration",
  "routes.legs.steps.travelMode",
  "routes.legs.steps.polyline",
  "routes.legs.steps.navigationInstruction",
  "routes.legs.steps.transitDetails",
  // The docs disagree on where the fare lives, so ask for both.
  "routes.localizedValues",
  "routes.travelAdvisory.transitFare",
].join(",")

// Google's terms limit how long route results may be stored.
const MAX_AGE_MS = 30 * 86_400_000

export function commuteConfigured() {
  return Boolean(process.env.GOOGLE_MAPS_API_KEY)
}

function inputsHash(listing: Pick<Listing, "lat" | "lng">, place: Place) {
  return createHash("sha1")
    .update([listing.lat, listing.lng, place.lat, place.lng, place.arriveBy].join("|"))
    .digest("hex")
}

async function fetchTransitRoutes(origin: { lat: number; lng: number }, place: Place) {
  const res = await fetch(ROUTES_URL, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": process.env.GOOGLE_MAPS_API_KEY!,
      "x-goog-fieldmask": FIELD_MASK,
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
      destination: { location: { latLng: { latitude: place.lat, longitude: place.lng } } },
      travelMode: "TRANSIT",
      arrivalTime: nextCommuteArrival(place.arriveBy).toISOString(),
      computeAlternativeRoutes: true,
      polylineEncoding: "GEO_JSON_LINESTRING",
      languageCode: "en-US",
      units: "IMPERIAL",
    }),
  })
  if (!res.ok) throw new Error(`Routes API ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = (await res.json()) as { routes?: RoutesApiRoute[] }
  return (data.routes ?? []).map(summarizeRoute).sort((a, b) => a.durationSec - b.durationSec)
}

async function computeOne(listing: Listing, place: Place, { force = false } = {}) {
  if (listing.lat == null || listing.lng == null) return
  const hash = inputsHash(listing, place)
  const existing = await db.query.commutes.findFirst({
    where: and(eq(commutes.listingId, listing.id), eq(commutes.placeId, place.id), eq(commutes.mode, "transit")),
  })
  const fresh = existing?.fetchedAt && Date.now() - existing.fetchedAt.getTime() < MAX_AGE_MS
  if (!force && existing?.inputsHash === hash && fresh && !existing.error) return

  let values
  try {
    const [best, ...alternatives] = await fetchTransitRoutes({ lat: listing.lat, lng: listing.lng }, place)
    values = best
      ? {
          durationSec: best.durationSec,
          walkSec: best.walkSec,
          firstWalkSec: best.firstWalkSec,
          firstWalkM: best.firstWalkM,
          firstStation: best.firstStation,
          transfers: best.transfers,
          lines: best.lines,
          fare: best.fare,
          route: best,
          alternatives,
          error: null,
        }
      : { durationSec: null, route: null, alternatives: [], error: "No transit route found" }
  } catch (error) {
    values = { error: error instanceof Error ? error.message : String(error) }
  }
  await db
    .insert(commutes)
    .values({ listingId: listing.id, placeId: place.id, mode: "transit", ...values, inputsHash: hash, fetchedAt: new Date() })
    .onConflictDoUpdate({
      target: [commutes.listingId, commutes.placeId, commutes.mode],
      set: { ...values, inputsHash: hash, fetchedAt: new Date() },
    })
}

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn))
}

export async function computeCommutesForListing(listingId: string, opts?: { force?: boolean }) {
  if (!commuteConfigured()) return
  const listing = await db.query.listings.findFirst({ where: eq(listings.id, listingId) })
  if (!listing) return
  const allPlaces = await db.select().from(places)
  await inBatches(allPlaces, 3, (place) => computeOne(listing, place, opts))
}

export async function computeCommutesForPlace(placeId: string) {
  if (!commuteConfigured()) return
  const place = await db.query.places.findFirst({ where: eq(places.id, placeId) })
  if (!place) return
  const active = await db
    .select()
    .from(listings)
    .where(and(isNotNull(listings.lat), notInArray(listings.status, INACTIVE_STATUSES)))
  await inBatches(active, 4, (listing) => computeOne(listing, place))
}
