import { eq } from "drizzle-orm"
import { z } from "zod"

import { verifyApiToken } from "@/lib/api-tokens"
import { db } from "@/lib/db"
import { listings } from "@/lib/db/schema"
import { json, preflight } from "@/lib/ingest/api"
import { LISTING_STATUSES, type ListingStatus } from "@/lib/listing-fields"

const bodySchema = z.object({
  id: z.uuid(),
  status: z.enum(LISTING_STATUSES.map((s) => s.value) as [ListingStatus, ...ListingStatus[]]),
})

export function OPTIONS() {
  return preflight()
}

export async function POST(request: Request) {
  if (!(await verifyApiToken(request))) return json({ error: "Invalid or missing API token" }, { status: 401 })
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json({ error: z.prettifyError(parsed.error) }, { status: 400 })
  const existing = await db.query.listings.findFirst({ where: eq(listings.id, parsed.data.id) })
  if (!existing) return json({ error: "Not found" }, { status: 404 })
  await db
    .update(listings)
    .set({ status: parsed.data.status, fieldSources: { ...existing.fieldSources, status: "user" } })
    .where(eq(listings.id, parsed.data.id))
  return json({ ok: true })
}
