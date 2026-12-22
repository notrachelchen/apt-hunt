import { after } from "next/server"
import { z } from "zod"

import { verifyApiToken } from "@/lib/api-tokens"
import { extractListing } from "@/lib/ingest"
import { extensionListing, json, preflight } from "@/lib/ingest/api"
import { canonicalizeUrl } from "@/lib/ingest/url"
import { enrichListing } from "@/lib/listings/enrich"
import { saveDraft } from "@/lib/listings/save"

export const maxDuration = 60

const bodySchema = z.object({
  url: z.url(),
  html: z.string().max(8_000_000),
  images: z.array(z.string()).max(100).optional(),
})

export function OPTIONS() {
  return preflight()
}

/** Called by the Chrome extension with the page it's looking at. */
export async function POST(request: Request) {
  if (!(await verifyApiToken(request))) return json({ error: "Invalid or missing API token" }, { status: 401 })
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json({ error: z.prettifyError(parsed.error) }, { status: 400 })
  if (!canonicalizeUrl(parsed.data.url)) return json({ error: "Unsupported URL" }, { status: 400 })

  const draft = extractListing(parsed.data)
  const { id, created } = await saveDraft(draft)
  after(() => enrichListing(id))
  const listing = await extensionListing(id, new URL(request.url).origin)
  return json({ created, listing })
}
