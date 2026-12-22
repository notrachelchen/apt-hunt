import type { NearbyStation } from "@/lib/db/schema"
import stationsData from "@/data/stations.json"

type Station = {
  id: string
  complexId: string
  name: string
  borough: string
  routes: string[]
  lat: number
  lng: number
  ada: boolean
}

const STATIONS = stationsData as Station[]

/** Great-circle distance in meters. */
export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

// Manhattan grid detour factor and a 80 m/min (3 mph) walking pace.
const DETOUR = 1.3
const WALK_M_PER_MIN = 80

/**
 * Closest station complexes (stations sharing a complex, like Union Sq, are merged so
 * each shows all its lines). Distances are straight-line times a street-grid factor.
 */
export function nearbyStations(lat: number, lng: number, { limit = 3, maxM = 1000 } = {}): NearbyStation[] {
  const byComplex = new Map<string, NearbyStation>()
  for (const s of STATIONS) {
    const distanceM = Math.round(haversineM(lat, lng, s.lat, s.lng) * DETOUR)
    if (distanceM > maxM) continue
    const existing = byComplex.get(s.complexId)
    if (!existing) {
      byComplex.set(s.complexId, {
        id: s.complexId,
        name: s.name,
        routes: [...s.routes],
        distanceM,
        walkMin: Math.max(1, Math.round(distanceM / WALK_M_PER_MIN)),
      })
      continue
    }
    existing.routes = [...new Set([...existing.routes, ...s.routes])]
    if (distanceM < existing.distanceM) {
      existing.distanceM = distanceM
      existing.walkMin = Math.max(1, Math.round(distanceM / WALK_M_PER_MIN))
    }
  }
  return [...byComplex.values()].sort((a, b) => a.distanceM - b.distanceM).slice(0, limit)
}

export function allStations() {
  return STATIONS
}
