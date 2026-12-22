import { and, eq, or } from "drizzle-orm"

import { verifyApiToken } from "@/lib/api-tokens"
import { db } from "@/lib/db"
import { listings } from "@/lib/db/schema"
import { extensionListing, json, preflight } from "@/lib/ingest/api"
import { canonicalizeUrl, listingIdFromUrl, sourceFromUrl } from "@/lib/ingest/url"

export function OPTIONS() {
  return preflight()
}

/** Is this page already saved? Drives the extension's ✓ badge. */
export async function GET(request: Request) {
  if (!(await verifyApiToken(request))) return json({ error: "Invalid or missing API token" }, { status: 401 })
  const url = new URL(request.url).searchParams.get("url") ?? ""
  const canonical = canonicalizeUrl(url)
  if (!canonical) return json({ listing: null })
  const sourceId = listingIdFromUrl(url)
  const [row] = await db
    .select({ id: listings.id })
    .from(listings)
    .where(
      or(
        eq(listings.canonicalUrl, canonical),
        sourceId ? and(eq(listings.source, sourceFromUrl(url)), eq(listings.sourceListingId, sourceId)) : undefined
      )
    )
    .limit(1)
  return json({ listing: row ? await extensionListing(row.id, new URL(request.url).origin) : null })
}
