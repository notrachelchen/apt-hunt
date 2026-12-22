// Local development only: loads the test fixtures as demo listings so every page has data.
// Run with: npm run seed:demo        Remove with: npm run seed:demo -- --clear
import { readFileSync } from "node:fs"
import path from "node:path"

import { config } from "dotenv"

config({ path: ".env.local" })

async function main() {
  const { db } = await import("@/lib/db")
  const { listings, places } = await import("@/lib/db/schema")
  const { extractListing } = await import("@/lib/ingest")
  const { saveDraft } = await import("@/lib/listings/save")
  const { enrichListing } = await import("@/lib/listings/enrich")
  const { geosearch } = await import("@/lib/address/geosearch")
  const { inArray } = await import("drizzle-orm")

  const fixtures = [
    ["https://streeteasy.com/building/245-east-13-street-new_york/4b", "streeteasy-rsc.html"],
    ["https://www.renthop.com/listings/120-n-7th-st/3r/12345678", "jsonld-apartment.html"],
    ["https://newyork.craigslist.org/que/apa/d/astoria-sunny/7712345678.html", "craigslist.html"],
  ] as const

  if (process.argv.includes("--clear")) {
    const urls = fixtures.map(([url]) => url)
    const { canonicalizeUrl } = await import("@/lib/ingest/url")
    await db.delete(listings).where(inArray(listings.canonicalUrl, urls.map((u) => canonicalizeUrl(u)!)))
    await db.delete(places).where(inArray(places.label, ["Office (demo)"]))
    console.log("Demo data removed")
    process.exit(0)
  }

  const office = await geosearch("1 Vanderbilt Ave, Manhattan")
  if (office) {
    await db
      .insert(places)
      .values({ label: "Office (demo)", address: office.label, lat: office.lat, lng: office.lng, isPrimary: true })
      .onConflictDoNothing()
  }
  for (const [url, file] of fixtures) {
    const html = readFileSync(path.join(import.meta.dirname, "..", "tests/fixtures/pages", file), "utf8")
    const { id, created } = await saveDraft(extractListing({ url, html }))
    await enrichListing(id)
    console.log(`${created ? "created" : "updated"} ${id} from ${file}`)
  }
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
