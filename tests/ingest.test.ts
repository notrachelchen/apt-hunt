import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { extractListing, stubFromUrl } from "@/lib/ingest"
import { draftFromText } from "@/lib/ingest/heuristics"
import { canonicalizeUrl, listingIdFromUrl, sourceFromUrl, unwrapTrackingUrl } from "@/lib/ingest/url"

const fixture = (name: string) => readFileSync(path.join(__dirname, "fixtures/pages", name), "utf8")

describe("extractListing", () => {
  it("reads JSON-LD and fills gaps from page text", () => {
    const d = extractListing({ url: "https://www.renthop.com/listings/120-n-7th-st/3r/12345678", html: fixture("jsonld-apartment.html") })
    expect(d).toMatchObject({
      source: "renthop",
      address: "120 North 7th Street",
      unit: "3R",
      zip: "11249",
      beds: 2,
      baths: 1,
      sqft: 850,
      grossRent: 4250,
      lat: 40.7196,
      lng: -73.9588,
      laundry: "in_unit",
      dishwasher: true,
      brokerFeePayer: "none",
      pets: "cats_dogs",
      utilitiesIncluded: { heatHotWater: true },
    })
    expect(d.photos).toEqual(["https://photos.example.com/a.jpg", "https://photos.example.com/b.jpg"])
  })

  it("reads StreetEasy og tags and escaped page data", () => {
    const d = extractListing({ url: "https://streeteasy.com/building/245-east-13-street-new_york/4b?utm_source=x", html: fixture("streeteasy-rsc.html") })
    expect(d).toMatchObject({
      source: "streeteasy",
      canonicalUrl: "https://streeteasy.com/building/245-east-13-street-new_york/4b",
      sourceListingId: "4567890",
      address: "245 East 13th Street",
      unit: "4B",
      neighborhood: "East Village",
      borough: "Manhattan",
      grossRent: 3950,
      netEffectiveRent: 3620,
      concession: "1 mo free on 13-mo lease",
      leaseMonths: 13,
      brokerFeePayer: "none",
      beds: 1,
      baths: 1,
      sqft: 600,
      zip: "10003",
      lat: 40.73155,
      lng: -73.98545,
      availableDate: "2027-02-01",
      buildingType: "walkup",
      laundry: "in_building",
      stove: "gas",
    })
    // One URL per photo id, even when several sizes appear on the page.
    expect(d.photos).toHaveLength(2)
  })

  it("reads Craigslist attributes", () => {
    const d = extractListing({ url: "https://newyork.craigslist.org/que/apa/d/astoria-sunny/7712345678.html", html: fixture("craigslist.html") })
    expect(d).toMatchObject({
      source: "craigslist",
      sourceListingId: "7712345678",
      title: "Sunny 1BR in Astoria",
      grossRent: 2800,
      address: "31-14 30th Ave",
      lat: 40.7644,
      lng: -73.9235,
      beds: 1,
      baths: 1,
      sqft: 650,
      pets: "cats",
      laundry: "in_building",
      elevator: true,
      floor: 3,
    })
    expect(d.photos).toHaveLength(2)
  })
})

describe("stubFromUrl", () => {
  it("builds a StreetEasy stub from the URL", () => {
    expect(stubFromUrl("https://streeteasy.com/building/245-east-13-street-new_york/4b")).toMatchObject({
      source: "streeteasy",
      address: "245 East 13th Street",
      unit: "4B",
      needsCapture: true,
    })
  })
})

describe("draftFromText", () => {
  it("parses NYC listing language", () => {
    expect(
      draftFromText("Net effective rent $3,200. Gross rent: $3,500. 2 months free on a 14-month lease. Studio, 450 sq ft, full-time doorman, rent-stabilized, south-facing")
    ).toMatchObject({
      netEffectiveRent: 3200,
      grossRent: 3500,
      concession: "2 mo free on 14-mo lease",
      leaseMonths: 14,
      beds: 0,
      sqft: 450,
      doorman: "full_time",
      rentStabilized: "yes",
      exposure: ["S"],
    })
  })
})

describe("toNumber", async () => {
  const { toNumber, toInt } = await import("@/lib/ingest/types")
  it.each([
    ["$4,250/mo", 4250],
    ["-73.98545", -73.98545],
    [" 1.5 baths", 1.5],
    ["none", null],
    [3, 3],
  ])("%s", (input, expected) => {
    expect(toNumber(input)).toBe(expected)
  })
  it("rounds ints", () => expect(toInt("850.6")).toBe(851))
})

describe("url helpers", () => {
  it("canonicalizes", () => {
    expect(canonicalizeUrl("https://www.zillow.com/homedetails/123_zpid/?utm=1#x")).toBe("https://zillow.com/homedetails/123_zpid")
  })
  it("detects source and listing ids", () => {
    expect(sourceFromUrl("https://streeteasy.com/rental/4567890")).toBe("streeteasy")
    expect(listingIdFromUrl("https://streeteasy.com/rental/4567890")).toBe("4567890")
    expect(listingIdFromUrl("https://www.zillow.com/homedetails/1-Main-St/98765_zpid/")).toBe("98765")
  })
  it("unwraps tracking redirects", () => {
    expect(unwrapTrackingUrl("https://click.example.com/ls/click?upn=1&url=https%3A%2F%2Fstreeteasy.com%2Frental%2F4567890")).toBe(
      "https://streeteasy.com/rental/4567890"
    )
  })
})
