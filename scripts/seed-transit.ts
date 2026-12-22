// Downloads MTA open data into data/ (committed, so builds don't depend on these APIs).
// Run with: npm run seed:transit
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

const OUT = path.join(import.meta.dirname, "..", "data")

type StationRow = {
  gtfs_stop_id: string
  complex_id: string
  stop_name: string
  borough: string
  daytime_routes: string
  gtfs_latitude: string
  gtfs_longitude: string
  ada: string
}

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  return (await res.json()) as T
}

const round = (n: number) => Math.round(n * 1e5) / 1e5

type Pt = [number, number]

// Douglas-Peucker simplification; ~8 m tolerance keeps lines smooth at street zoom.
function simplify(points: Pt[], tolerance = 0.00008): Pt[] {
  if (points.length < 3) return points
  const [ax, ay] = points[0]
  const [bx, by] = points[points.length - 1]
  let maxDist = 0
  let index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i]
    const dx = bx - ax
    const dy = by - ay
    const len = Math.hypot(dx, dy) || 1e-12
    const dist = Math.abs(dy * px - dx * py + bx * ay - by * ax) / len
    if (dist > maxDist) {
      maxDist = dist
      index = i
    }
  }
  if (maxDist <= tolerance) return [points[0], points[points.length - 1]]
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)]
}

function simplifyLines(lines: Pt[][]): Pt[][] {
  return lines.map((line) => simplify(line).map(([x, y]) => [round(x), round(y)] as Pt))
}

async function main() {
  const colorRows = await json<{ operator: string; service: string; hex_color: string }[]>(
    "https://data.ny.gov/resource/3uhz-sej2.json?$limit=500"
  )
  const colors: Record<string, string> = {}
  for (const row of colorRows.filter((r) => r.operator === "New York City Subway")) {
    for (const route of row.service.split(",")) colors[route.trim()] = row.hex_color
  }
  colors.FS = colors.S
  colors.GS = colors.S
  colors.H = colors.S
  colors.SIR = colorRows.find((r) => r.operator === "Staten Island Railway")?.hex_color ?? "#08179C"
  writeFileSync(path.join(OUT, "line-colors.json"), JSON.stringify(colors, null, 2) + "\n")

  const stationRows = await json<StationRow[]>("https://data.ny.gov/resource/39hk-dx4f.json?$limit=1000")
  const stations = stationRows.map((r) => ({
    id: r.gtfs_stop_id,
    complexId: r.complex_id,
    name: r.stop_name,
    borough: r.borough,
    routes: r.daytime_routes.split(" ").filter(Boolean),
    lat: Number(r.gtfs_latitude),
    lng: Number(r.gtfs_longitude),
    ada: r.ada !== "0",
  }))
  writeFileSync(path.join(OUT, "stations.json"), JSON.stringify(stations) + "\n")

  const lines = await json<{ features: { properties: Record<string, string>; geometry: { coordinates: unknown } }[] }>(
    "https://data.ny.gov/api/v3/views/s692-irgq/query.geojson?accessType=DOWNLOAD"
  )
  const colorFor = (service: string) =>
    colors[service] ?? colors[service.split(" ")[0]] ?? (/^S[FRT]$/.test(service) ? colors.S : "#7C858C")
  const features = lines.features.map((f) => {
    const service = f.properties.service ?? f.properties.service_name ?? ""
    return {
      type: "Feature",
      properties: { service, color: colorFor(service) },
      geometry: { type: "MultiLineString", coordinates: simplifyLines(f.geometry.coordinates as Pt[][]) },
    }
  })
  // Served statically so the map can load it by URL instead of bundling it.
  mkdirSync(path.join(import.meta.dirname, "..", "public", "data"), { recursive: true })
  writeFileSync(
    path.join(import.meta.dirname, "..", "public", "data", "subway-lines.geojson"),
    JSON.stringify({ type: "FeatureCollection", features }) + "\n"
  )

  console.log(`colors: ${Object.keys(colors).length}, stations: ${stations.length}, line features: ${features.length}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
