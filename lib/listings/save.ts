import "server-only"

import { and, eq, sql } from "drizzle-orm"

import { addressKey, normalizeUnit } from "@/lib/address/normalize"
import { db } from "@/lib/db"
import { contacts, listingContacts, listings, photos, type Listing, type NewListing } from "@/lib/db/schema"
import type { DraftContact, ListingDraft } from "@/lib/ingest/types"

async function findExisting(draft: ListingDraft, addrKey: string | null): Promise<Listing | undefined> {
  if (draft.canonicalUrl) {
    const byUrl = await db.query.listings.findFirst({ where: eq(listings.canonicalUrl, draft.canonicalUrl) })
    if (byUrl) return byUrl
  }
  if (draft.source && draft.sourceListingId) {
    const byId = await db.query.listings.findFirst({
      where: and(eq(listings.source, draft.source), eq(listings.sourceListingId, draft.sourceListingId)),
    })
    if (byId) return byId
  }
  if (addrKey) {
    const sameBuilding = await db.select().from(listings).where(eq(listings.addrKey, addrKey))
    const unit = normalizeUnit(draft.unit)
    return sameBuilding.find((l) => normalizeUnit(l.unit) === unit)
  }
  return undefined
}

/**
 * Create a listing from a draft, or merge the draft into the matching listing.
 * Fields the user edited by hand are never overwritten.
 */
export async function saveDraft(draft: ListingDraft): Promise<{ id: string; created: boolean }> {
  const { photos: photoUrls = [], contact, ...fields } = draft
  const addrKey = addressKey(fields.address)
  const existing = await findExisting(draft, addrKey)

  const values: Partial<NewListing> = {}
  for (const [key, value] of Object.entries(fields) as [keyof NewListing, unknown][]) {
    if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) continue
    if (existing?.fieldSources[key] === "user") continue
    ;(values as Record<string, unknown>)[key] = value
  }
  if (addrKey) values.addrKey = addrKey

  // A full capture clears the "needs capture" flag; a stub never re-sets it on a full listing.
  const isStub = draft.needsCapture === true
  values.needsCapture = isStub ? (existing ? existing.needsCapture : true) : false

  let id: string
  let created = false
  if (existing) {
    id = existing.id
    // Coordinates/BBL come from geocoding the address; re-geocode if the address changed.
    if (values.address && values.address !== existing.address && existing.fieldSources.lat !== "user") {
      values.lat ??= null
      values.lng ??= null
      values.bbl ??= null
      values.bin ??= null
    }
    const fieldSources = { ...existing.fieldSources }
    for (const key of Object.keys(values)) fieldSources[key] ??= "import"
    await db
      .update(listings)
      .set({ ...values, fieldSources })
      .where(eq(listings.id, id))
  } else {
    const fieldSources = Object.fromEntries(Object.keys(values).map((k) => [k, "import" as const]))
    const [row] = await db
      .insert(listings)
      .values({ ...values, fieldSources })
      .returning({ id: listings.id })
    id = row.id
    created = true
  }

  if (photoUrls.length) await addPhotos(id, photoUrls)
  if (contact && (contact.email || contact.phone || contact.name)) await linkContact(id, contact)
  return { id, created }
}

export async function addPhotos(listingId: string, urls: string[]) {
  const [{ maxPosition }] = await db
    .select({ maxPosition: sql<number>`coalesce(max(${photos.position}), -1)` })
    .from(photos)
    .where(eq(photos.listingId, listingId))
  await db
    .insert(photos)
    .values(urls.map((sourceUrl, i) => ({ listingId, sourceUrl, position: Number(maxPosition) + 1 + i })))
    .onConflictDoNothing()
}

export async function linkContact(listingId: string, contact: DraftContact, role = "agent") {
  const email = contact.email?.trim().toLowerCase() || null
  let contactId: string | undefined
  if (email) {
    const [row] = await db
      .insert(contacts)
      .values({ email, name: contact.name, phone: contact.phone, brokerage: contact.brokerage })
      .onConflictDoUpdate({
        target: contacts.email,
        set: {
          name: sql`coalesce(${contacts.name}, excluded.name)`,
          phone: sql`coalesce(${contacts.phone}, excluded.phone)`,
          brokerage: sql`coalesce(${contacts.brokerage}, excluded.brokerage)`,
        },
      })
      .returning({ id: contacts.id })
    contactId = row.id
  } else {
    const [row] = await db
      .insert(contacts)
      .values({ name: contact.name, phone: contact.phone, brokerage: contact.brokerage })
      .returning({ id: contacts.id })
    contactId = row.id
  }
  await db.insert(listingContacts).values({ listingId, contactId, role }).onConflictDoNothing()
  return contactId
}
