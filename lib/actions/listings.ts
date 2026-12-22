"use server"

import { and, eq } from "drizzle-orm"
import { refresh } from "next/cache"
import { after } from "next/server"
import { z } from "zod"

import { addressKey } from "@/lib/address/normalize"
import { computeCommutesForListing } from "@/lib/commute"
import { db } from "@/lib/db"
import { listings, listingContacts, photos, type NewListing } from "@/lib/db/schema"
import { extractListing, fetchListingPage, stubFromUrl } from "@/lib/ingest"
import { canonicalizeUrl } from "@/lib/ingest/url"
import { listingPatchSchema, type ListingPatch } from "@/lib/listing-schema"
import { enrichListing } from "@/lib/listings/enrich"
import { addPhotos, linkContact, saveDraft } from "@/lib/listings/save"
import { requireUser } from "@/lib/session"

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string }

export async function importListingFromUrl(
  url: string
): Promise<ActionResult<{ id: string; created: boolean; needsCapture: boolean }>> {
  await requireUser()
  if (!canonicalizeUrl(url)) return { ok: false, error: "That doesn't look like a listing URL." }

  const page = await fetchListingPage(url)
  const draft = page.ok ? extractListing({ url: page.finalUrl, html: page.html }) : stubFromUrl(url)
  if (page.ok) draft.sourceUrl = url
  const { id, created } = await saveDraft(draft)
  after(() => enrichListing(id))
  refresh()
  return { ok: true, data: { id, created, needsCapture: !page.ok } }
}

function toColumns(patch: ListingPatch): Partial<NewListing> {
  const { contactedAt, tourAt, ...rest } = patch
  const columns: Partial<NewListing> = { ...rest }
  if (contactedAt !== undefined) columns.contactedAt = contactedAt ? new Date(contactedAt) : null
  if (tourAt !== undefined) columns.tourAt = tourAt ? new Date(tourAt) : null
  return columns
}

/** Create a listing by hand. Every field counts as user-entered. */
export async function createListing(input: ListingPatch): Promise<ActionResult<{ id: string }>> {
  await requireUser()
  const parsed = listingPatchSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
  const columns = toColumns(parsed.data)
  const fieldSources = Object.fromEntries(Object.keys(columns).map((k) => [k, "user" as const]))
  const [row] = await db
    .insert(listings)
    .values({
      ...columns,
      source: "other",
      canonicalUrl: columns.sourceUrl ? canonicalizeUrl(columns.sourceUrl) : null,
      addrKey: addressKey(columns.address),
      fieldSources,
    })
    .returning({ id: listings.id })
  after(() => enrichListing(row.id))
  return { ok: true, data: { id: row.id } }
}

const LOCATION_FIELDS = ["address", "unit", "borough", "zip"] as const

/** Partial update from the edit forms. Edited fields are protected from re-imports. */
export async function updateListing(id: string, input: ListingPatch): Promise<ActionResult> {
  await requireUser()
  const parsed = listingPatchSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
  const existing = await db.query.listings.findFirst({ where: eq(listings.id, id) })
  if (!existing) return { ok: false, error: "Listing not found" }

  const columns = toColumns(parsed.data)
  const fieldSources = { ...existing.fieldSources }
  for (const key of Object.keys(columns)) fieldSources[key] = "user"

  const addressChanged = LOCATION_FIELDS.some((k) => k in columns && columns[k] !== existing[k])
  const coordsEdited = "lat" in columns || "lng" in columns
  if (columns.address !== undefined) columns.addrKey = addressKey(columns.address)
  if (addressChanged && !coordsEdited) {
    Object.assign(columns, { lat: null, lng: null, bbl: null, bin: null, nearbyStations: null })
    delete fieldSources.lat
    delete fieldSources.lng
  }
  if (columns.sourceUrl !== undefined) columns.canonicalUrl = columns.sourceUrl ? canonicalizeUrl(columns.sourceUrl) : null

  await db
    .update(listings)
    .set({ ...columns, fieldSources })
    .where(eq(listings.id, id))
  if (addressChanged || coordsEdited) after(() => enrichListing(id))
  refresh()
  return { ok: true, data: undefined }
}

export async function deleteListing(id: string): Promise<ActionResult> {
  await requireUser()
  await db.delete(listings).where(eq(listings.id, id))
  return { ok: true, data: undefined }
}

export async function addPhotoUrls(id: string, urls: string[]): Promise<ActionResult> {
  await requireUser()
  const valid = urls.map((u) => u.trim()).filter((u) => z.url().safeParse(u).success)
  if (!valid.length) return { ok: false, error: "No valid image URLs" }
  await addPhotos(id, valid)
  after(() => enrichListing(id))
  refresh()
  return { ok: true, data: undefined }
}

export async function removePhoto(photoId: string): Promise<ActionResult> {
  await requireUser()
  await db.delete(photos).where(eq(photos.id, photoId))
  refresh()
  return { ok: true, data: undefined }
}

const contactSchema = z.object({
  name: z.string().trim().max(200).nullable(),
  email: z.email().nullable(),
  phone: z.string().trim().max(40).nullable(),
  brokerage: z.string().trim().max(200).nullable(),
})

export async function addContact(listingId: string, input: z.input<typeof contactSchema>): Promise<ActionResult> {
  await requireUser()
  const parsed = contactSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
  await linkContact(listingId, parsed.data)
  refresh()
  return { ok: true, data: undefined }
}

export async function removeContact(listingId: string, contactId: string): Promise<ActionResult> {
  await requireUser()
  await db
    .delete(listingContacts)
    .where(and(eq(listingContacts.listingId, listingId), eq(listingContacts.contactId, contactId)))
  refresh()
  return { ok: true, data: undefined }
}

export async function refreshCommutes(listingId: string): Promise<ActionResult> {
  await requireUser()
  await computeCommutesForListing(listingId, { force: true })
  refresh()
  return { ok: true, data: undefined }
}

export async function reenrichListing(listingId: string): Promise<ActionResult> {
  await requireUser()
  await enrichListing(listingId)
  refresh()
  return { ok: true, data: undefined }
}
