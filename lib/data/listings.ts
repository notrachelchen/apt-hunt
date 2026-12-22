import "server-only"

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import { db } from "@/lib/db"
import {
  appSettings,
  buildingHealth,
  commutes,
  contacts,
  emailThreads,
  listingContacts,
  listings,
  photos,
  places,
  type Commute,
  type Listing,
  type Photo,
  type Place,
} from "@/lib/db/schema"
import { requireUser } from "@/lib/session"

export type ListingSummary = Listing & {
  photo: string | null
  photoCount: number
  commute: Pick<Commute, "durationSec" | "firstWalkSec" | "firstStation" | "transfers" | "lines" | "error"> | null
  unreadThreads: number
  threadCount: number
}

export const photoSrc = (p: Pick<Photo, "blobUrl" | "sourceUrl">) => p.blobUrl ?? p.sourceUrl

export async function getPrimaryPlace(): Promise<Place | null> {
  await requireUser()
  const rows = await db.select().from(places).orderBy(desc(places.isPrimary), asc(places.createdAt)).limit(1)
  return rows[0] ?? null
}

/** Everything the grid, map and compare views need, one row per listing. */
export async function getListingSummaries(): Promise<ListingSummary[]> {
  await requireUser()
  const primary = await getPrimaryPlace()
  const rows = await db.select().from(listings).orderBy(desc(listings.updatedAt))
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)

  const [photoRows, commuteRows, threadRows] = await Promise.all([
    db
      .select({ listingId: photos.listingId, blobUrl: photos.blobUrl, sourceUrl: photos.sourceUrl, position: photos.position })
      .from(photos)
      .where(inArray(photos.listingId, ids))
      .orderBy(asc(photos.position)),
    primary
      ? db
          .select()
          .from(commutes)
          .where(and(inArray(commutes.listingId, ids), eq(commutes.placeId, primary.id), eq(commutes.mode, "transit")))
      : Promise.resolve([] as Commute[]),
    db
      .select({
        listingId: emailThreads.listingId,
        total: sql<number>`count(*)::int`,
        unread: sql<number>`count(*) filter (where ${emailThreads.unread})::int`,
      })
      .from(emailThreads)
      .where(and(inArray(emailThreads.listingId, ids), inArray(emailThreads.matchStatus, ["auto", "confirmed"])))
      .groupBy(emailThreads.listingId),
  ])

  return rows.map((listing) => {
    const listingPhotos = photoRows.filter((p) => p.listingId === listing.id)
    const commute = commuteRows.find((c) => c.listingId === listing.id)
    const threads = threadRows.find((t) => t.listingId === listing.id)
    return {
      ...listing,
      photo: listingPhotos[0] ? photoSrc(listingPhotos[0]) : null,
      photoCount: listingPhotos.length,
      commute: commute
        ? {
            durationSec: commute.durationSec,
            firstWalkSec: commute.firstWalkSec,
            firstStation: commute.firstStation,
            transfers: commute.transfers,
            lines: commute.lines,
            error: commute.error,
          }
        : null,
      unreadThreads: threads?.unread ?? 0,
      threadCount: threads?.total ?? 0,
    }
  })
}

export async function getListingDetail(id: string) {
  await requireUser()
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const listing = await db.query.listings.findFirst({ where: eq(listings.id, id) })
  if (!listing) return null

  const [photoRows, contactRows, commuteRows, allPlaces, health] = await Promise.all([
    db.select().from(photos).where(eq(photos.listingId, id)).orderBy(asc(photos.position)),
    db
      .select({ contact: contacts, role: listingContacts.role })
      .from(listingContacts)
      .innerJoin(contacts, eq(contacts.id, listingContacts.contactId))
      .where(eq(listingContacts.listingId, id)),
    db.select().from(commutes).where(eq(commutes.listingId, id)),
    db.select().from(places).orderBy(desc(places.isPrimary), asc(places.createdAt)),
    listing.bbl ? db.query.buildingHealth.findFirst({ where: eq(buildingHealth.bbl, listing.bbl) }) : null,
  ])

  return {
    listing,
    photos: photoRows,
    contacts: contactRows.map((r) => ({ ...r.contact, role: r.role })),
    commutes: allPlaces.map((place) => ({ place, commute: commuteRows.find((c) => c.placeId === place.id) ?? null })),
    health: health ?? null,
  }
}

export type ListingDetail = NonNullable<Awaited<ReturnType<typeof getListingDetail>>>

export async function getListingOptions() {
  await requireUser()
  return db
    .select({ id: listings.id, address: listings.address, unit: listings.unit, title: listings.title, status: listings.status })
    .from(listings)
    .orderBy(desc(listings.updatedAt))
}

export async function getPlaces() {
  await requireUser()
  return db.select().from(places).orderBy(desc(places.isPrimary), asc(places.createdAt))
}

export async function getSettings() {
  await requireUser()
  const [row] = await db.insert(appSettings).values({ id: 1 }).onConflictDoNothing().returning()
  return row ?? (await db.query.appSettings.findFirst({ where: eq(appSettings.id, 1) }))!
}

export function listingLabel(l: Pick<Listing, "address" | "unit" | "title">) {
  if (l.address) return l.unit ? `${l.address} #${l.unit}` : l.address
  return l.title ?? "Untitled listing"
}

/** Map view: listings with a location plus the primary commute's route geometry. */
export async function getMapData() {
  await requireUser()
  const [summaries, allPlaces] = await Promise.all([getListingSummaries(), getPlaces()])
  const primary = allPlaces.find((p) => p.isPrimary) ?? allPlaces[0] ?? null
  const located = summaries.filter((l) => l.lat != null && l.lng != null)
  const routes = primary && located.length
    ? await db
        .select({ listingId: commutes.listingId, route: commutes.route })
        .from(commutes)
        .where(and(eq(commutes.placeId, primary.id), inArray(commutes.listingId, located.map((l) => l.id))))
    : []
  return {
    places: allPlaces,
    listings: located.map((l) => ({
      ...l,
      route: routes.find((r) => r.listingId === l.id)?.route ?? null,
    })),
    unlocated: summaries.length - located.length,
  }
}

export type MapData = Awaited<ReturnType<typeof getMapData>>
