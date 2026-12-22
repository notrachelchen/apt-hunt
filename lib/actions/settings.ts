"use server"

import { eq, ne } from "drizzle-orm"
import { refresh } from "next/cache"
import { after } from "next/server"
import { z } from "zod"

import type { ActionResult } from "@/lib/actions/listings"
import { geosearchAutocomplete, googleGeocode, type GeocodeResult } from "@/lib/address/geosearch"
import { createApiToken as createToken } from "@/lib/api-tokens"
import { computeCommutesForPlace } from "@/lib/commute"
import { db } from "@/lib/db"
import { apiTokens, appSettings, places } from "@/lib/db/schema"
import { requireUser } from "@/lib/session"

export async function searchAddresses(query: string): Promise<GeocodeResult[]> {
  await requireUser()
  const q = query.trim()
  if (q.length < 3) return []
  const nyc = await geosearchAutocomplete(q)
  if (nyc.length) return nyc
  const other = await googleGeocode(q)
  return other ? [other] : []
}

const placeSchema = z.object({
  label: z.string().trim().min(1).max(60),
  address: z.string().trim().min(1).max(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  arriveBy: z.string().regex(/^\d{2}:\d{2}$/),
  isPrimary: z.boolean(),
})

export async function addPlace(input: z.input<typeof placeSchema>): Promise<ActionResult> {
  await requireUser()
  const parsed = placeSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
  const existing = await db.select({ id: places.id }).from(places)
  const isPrimary = parsed.data.isPrimary || existing.length === 0
  if (isPrimary) await db.update(places).set({ isPrimary: false })
  const [row] = await db
    .insert(places)
    .values({ ...parsed.data, isPrimary })
    .returning({ id: places.id })
  after(() => computeCommutesForPlace(row.id))
  refresh()
  return { ok: true, data: undefined }
}

export async function updatePlace(
  id: string,
  input: Partial<Pick<z.input<typeof placeSchema>, "label" | "arriveBy" | "isPrimary">>
): Promise<ActionResult> {
  await requireUser()
  const parsed = placeSchema.pick({ label: true, arriveBy: true, isPrimary: true }).partial().safeParse(input)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
  if (parsed.data.isPrimary) await db.update(places).set({ isPrimary: false }).where(ne(places.id, id))
  await db.update(places).set(parsed.data).where(eq(places.id, id))
  if (parsed.data.arriveBy) after(() => computeCommutesForPlace(id))
  refresh()
  return { ok: true, data: undefined }
}

export async function deletePlace(id: string): Promise<ActionResult> {
  await requireUser()
  await db.delete(places).where(eq(places.id, id))
  const [first] = await db.select().from(places).limit(1)
  if (first && !(await db.query.places.findFirst({ where: eq(places.isPrimary, true) }))) {
    await db.update(places).set({ isPrimary: true }).where(eq(places.id, first.id))
  }
  refresh()
  return { ok: true, data: undefined }
}

export async function updateHousehold(occupants: number): Promise<ActionResult> {
  await requireUser()
  const n = z.number().int().min(1).max(10).safeParse(occupants)
  if (!n.success) return { ok: false, error: "Between 1 and 10 people" }
  await db.insert(appSettings).values({ id: 1, occupants: n.data }).onConflictDoUpdate({ target: appSettings.id, set: { occupants: n.data } })
  refresh()
  return { ok: true, data: undefined }
}

const templatesSchema = z
  .array(z.object({ id: z.string().min(1).max(40), label: z.string().trim().min(1).max(40), body: z.string().trim().min(1).max(4000) }))
  .max(20)
  .nullable()

export async function saveTemplates(templates: z.input<typeof templatesSchema>): Promise<ActionResult> {
  await requireUser()
  const parsed = templatesSchema.safeParse(templates)
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
  await db
    .insert(appSettings)
    .values({ id: 1, templates: parsed.data })
    .onConflictDoUpdate({ target: appSettings.id, set: { templates: parsed.data } })
  refresh()
  return { ok: true, data: undefined }
}

export async function createApiToken(name: string): Promise<ActionResult<{ token: string }>> {
  await requireUser()
  const token = await createToken(name.trim() || "Chrome extension")
  refresh()
  return { ok: true, data: { token } }
}

export async function revokeApiToken(id: string): Promise<ActionResult> {
  await requireUser()
  await db.delete(apiTokens).where(eq(apiTokens.id, id))
  refresh()
  return { ok: true, data: undefined }
}
