import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { nearbyStations } from "@/lib/commute/stations"
import { nextCommuteArrival, nyTimeToUtc, summarizeRoute } from "@/lib/commute/summarize"

const route = JSON.parse(readFileSync(path.join(__dirname, "fixtures/routes/transit.json"), "utf8"))

describe("summarizeRoute", () => {
  const summary = summarizeRoute(route)

  it("merges consecutive walking steps", () => {
    expect(summary.steps.map((s) => s.kind)).toEqual(["walk", "transit", "walk", "transit", "walk"])
    expect(summary.steps[0]).toMatchObject({ durationSec: 300, distanceM: 370 })
  })

  it("derives the commute summary", () => {
    expect(summary).toMatchObject({
      durationSec: 1980,
      walkSec: 720,
      firstWalkSec: 300,
      firstWalkM: 370,
      firstStation: "1 Av",
      transfers: 1,
      fare: "$3.00",
    })
    expect(summary.lines.map((l) => l.name)).toEqual(["L", "4"])
  })

  it("falls back to MTA colors when Google omits text color", () => {
    expect(summary.lines[1]).toMatchObject({ color: "#00933c", textColor: "#ffffff" })
  })
})

describe("nextCommuteArrival", () => {
  it("picks a Tue-Thu at the arrive-by time in New York", () => {
    // Monday Dec 21 2026, noon ET -> Wednesday Dec 23 (Tue Dec 22 is only one day out)
    const now = new Date("2026-12-21T17:00:00Z")
    expect(nextCommuteArrival("09:00", now).toISOString()).toBe("2026-12-23T14:00:00.000Z")
  })

  it("skips holidays", () => {
    // Sunday Dec 20 -> Tue Dec 22
    expect(nextCommuteArrival("09:00", new Date("2026-12-20T17:00:00Z")).toISOString()).toBe("2026-12-22T14:00:00.000Z")
    // Tuesday Dec 22 -> Thu Dec 24 is a holiday, then Tue Dec 29
    expect(nextCommuteArrival("09:00", new Date("2026-12-22T17:00:00Z")).toISOString()).toBe("2026-12-29T14:00:00.000Z")
  })

  it("handles daylight saving time", () => {
    expect(nyTimeToUtc(2027, 7, 14, 9, 30).toISOString()).toBe("2027-07-14T13:30:00.000Z")
    expect(nyTimeToUtc(2027, 1, 13, 9, 30).toISOString()).toBe("2027-01-13T14:30:00.000Z")
  })
})

describe("nearbyStations", () => {
  it("finds stations near 245 E 13th St with merged complexes", () => {
    const stations = nearbyStations(40.732071, -73.98588)
    expect(stations.length).toBeGreaterThan(0)
    expect(stations[0].routes).toContain("L")
    const unionSq = stations.find((s) => s.name.includes("Union Sq") || s.routes.includes("4"))
    expect(unionSq?.routes).toEqual(expect.arrayContaining(["4", "5", "6", "L", "N", "Q", "R", "W"]))
  })
})
