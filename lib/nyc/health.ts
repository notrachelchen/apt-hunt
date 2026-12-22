import "server-only"

import { eq } from "drizzle-orm"

import { db } from "@/lib/db"
import { buildingHealth } from "@/lib/db/schema"

const SOCRATA = "https://data.cityofnewyork.us/resource"
const MAX_AGE_MS = 7 * 86_400_000

async function socrata<T>(dataset: string, params: Record<string, string>): Promise<T[]> {
  const url = new URL(`${SOCRATA}/${dataset}.json`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  const headers: Record<string, string> = {}
  if (process.env.SOCRATA_APP_TOKEN) headers["X-App-Token"] = process.env.SOCRATA_APP_TOKEN
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`Socrata ${dataset} ${res.status}`)
  return (await res.json()) as T[]
}

/**
 * Open HPD violations by class (C = immediately hazardous), 311 heat/hot-water
 * complaints in the last 12 months, and the latest annual bedbug filing.
 */
export async function refreshBuildingHealth(bbl: string, bin: string | null, { force = false } = {}) {
  if (!/^\d{10}$/.test(bbl)) return
  const existing = await db.query.buildingHealth.findFirst({ where: eq(buildingHealth.bbl, bbl) })
  if (!force && existing && Date.now() - existing.fetchedAt.getTime() < MAX_AGE_MS) return existing

  const yearAgo = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 19)
  const [violations, heat, bedbugs] = await Promise.all([
    socrata<{ class: string; count: string }>("wvxf-dwi5", {
      $select: "class,count(*)",
      $where: `bbl='${bbl}' AND violationstatus='Open'`,
      $group: "class",
    }),
    socrata<{ count: string }>("erm2-nwe9", {
      $select: "count(*)",
      $where: `bbl='${bbl}' AND complaint_type='HEAT/HOT WATER' AND created_date > '${yearAgo}'`,
    }),
    socrata<{
      filing_date: string
      infested_dwelling_unit_count: string
      eradicated_unit_count: string
      re_infested_dwelling_unit: string
    }>("wz6d-d3jb", { $where: `bbl='${bbl}'`, $order: "filing_date DESC", $limit: "1" }),
  ])

  const byClass = (c: string) => Number(violations.find((v) => v.class === c)?.count ?? 0)
  const latest = bedbugs[0]
  const values = {
    bin,
    hpdOpenA: byClass("A"),
    hpdOpenB: byClass("B"),
    hpdOpenC: byClass("C"),
    heatComplaints12m: Number(heat[0]?.count ?? 0),
    bedbugLatest: latest
      ? {
          filingDate: latest.filing_date.slice(0, 10),
          infestedUnits: Number(latest.infested_dwelling_unit_count),
          eradicatedUnits: Number(latest.eradicated_unit_count),
          reinfestedUnits: Number(latest.re_infested_dwelling_unit),
        }
      : null,
    fetchedAt: new Date(),
  }
  const [row] = await db
    .insert(buildingHealth)
    .values({ bbl, ...values })
    .onConflictDoUpdate({ target: buildingHealth.bbl, set: values })
    .returning()
  return row
}
