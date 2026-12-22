import type { CommuteLine, CommuteRoute, CommuteStep } from "@/lib/db/schema"
import { routeColor, routeTextColor } from "@/lib/subway"

// Subset of the Routes API v2 response we request through the field mask.
type LatLngLine = { geoJsonLinestring?: { coordinates: [number, number][] } }

export type RoutesApiStep = {
  distanceMeters?: number
  staticDuration?: string
  travelMode?: "WALK" | "TRANSIT" | string
  polyline?: LatLngLine
  navigationInstruction?: { instructions?: string }
  transitDetails?: {
    stopDetails?: {
      departureStop?: { name?: string }
      arrivalStop?: { name?: string }
      departureTime?: string
      arrivalTime?: string
    }
    localizedValues?: {
      departureTime?: { time?: { text?: string } }
      arrivalTime?: { time?: { text?: string } }
    }
    headsign?: string
    stopCount?: number
    transitLine?: {
      name?: string
      nameShort?: string
      color?: string
      textColor?: string
      vehicle?: { type?: string; name?: { text?: string } }
    }
  }
}

export type RoutesApiRoute = {
  duration?: string
  distanceMeters?: number
  legs?: { steps?: RoutesApiStep[] }[]
  localizedValues?: { transitFare?: { text?: string } }
  travelAdvisory?: { transitFare?: { currencyCode?: string; units?: string; nanos?: number } }
}

export function seconds(duration: string | undefined) {
  return duration ? Math.round(Number(duration.replace(/s$/, ""))) || 0 : 0
}

function lineOf(step: RoutesApiStep): CommuteLine {
  const line = step.transitDetails?.transitLine ?? {}
  const name = line.nameShort || line.name || "Transit"
  return {
    name,
    color: line.color || routeColor(name),
    textColor: line.textColor || routeTextColor(name),
    vehicle: line.vehicle?.type ?? "TRANSIT",
  }
}

function fareText(route: RoutesApiRoute): string | null {
  const localized = route.localizedValues?.transitFare?.text
  if (localized) return localized
  const fare = route.travelAdvisory?.transitFare
  if (!fare?.units && !fare?.nanos) return null
  const amount = Number(fare.units ?? 0) + (fare.nanos ?? 0) / 1e9
  return amount.toLocaleString("en-US", { style: "currency", currency: fare.currencyCode ?? "USD" })
}

/** Collapse the Routes API's turn-by-turn walking steps into one segment per walk. */
export function summarizeRoute(route: RoutesApiRoute): CommuteRoute {
  const steps: CommuteStep[] = []
  for (const step of route.legs?.flatMap((l) => l.steps ?? []) ?? []) {
    const durationSec = seconds(step.staticDuration)
    const distanceM = step.distanceMeters ?? 0
    const path = step.polyline?.geoJsonLinestring?.coordinates ?? []
    if (step.travelMode === "TRANSIT" && step.transitDetails) {
      const td = step.transitDetails
      steps.push({
        kind: "transit",
        durationSec,
        distanceM,
        line: lineOf(step),
        headsign: td.headsign,
        stopCount: td.stopCount,
        departureStop: td.stopDetails?.departureStop?.name ?? "",
        arrivalStop: td.stopDetails?.arrivalStop?.name ?? "",
        departureTime: td.localizedValues?.departureTime?.time?.text,
        arrivalTime: td.localizedValues?.arrivalTime?.time?.text,
        path,
      })
      continue
    }
    const last = steps.at(-1)
    if (last?.kind === "walk") {
      last.durationSec += durationSec
      last.distanceM += distanceM
      last.path = [...last.path, ...path]
    } else {
      steps.push({ kind: "walk", durationSec, distanceM, instruction: step.navigationInstruction?.instructions, path })
    }
  }

  const transitSteps = steps.filter((s) => s.kind === "transit")
  const firstWalk = steps[0]?.kind === "walk" && transitSteps.length ? steps[0] : null
  const firstTransit = transitSteps[0]
  return {
    durationSec: seconds(route.duration),
    distanceM: route.distanceMeters ?? 0,
    walkSec: steps.filter((s) => s.kind === "walk").reduce((sum, s) => sum + s.durationSec, 0),
    firstWalkSec: firstWalk?.durationSec ?? 0,
    firstWalkM: firstWalk?.distanceM ?? 0,
    firstStation: firstTransit?.kind === "transit" ? firstTransit.departureStop : null,
    transfers: Math.max(0, transitSteps.length - 1),
    lines: transitSteps.map((s) => (s.kind === "transit" ? s.line : null)).filter((l): l is CommuteLine => l !== null),
    fare: fareText(route),
    steps,
  }
}

const NY_TZ = "America/New_York"

function tzOffsetMs(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - date.getTime()
}

/** The UTC instant at which it is `hh:mm` on the given New York calendar date. */
export function nyTimeToUtc(year: number, month: number, day: number, hh: number, mm: number) {
  const guess = Date.UTC(year, month - 1, day, hh, mm)
  const first = guess - tzOffsetMs(new Date(guess), NY_TZ)
  // Second pass corrects for a DST change between the guess and the answer.
  return new Date(guess - tzOffsetMs(new Date(first), NY_TZ))
}

function isHoliday(month: number, day: number, weekday: number) {
  const fixed = ["1-1", "6-19", "7-4", "12-24", "12-25", "12-31"]
  if (fixed.includes(`${month}-${day}`)) return true
  // Thanksgiving: fourth Thursday of November.
  return month === 11 && weekday === 4 && day >= 22 && day <= 28
}

/**
 * Arrival time for commute routing: the next Tue–Thu at least two days out, skipping
 * holidays, so every listing is compared against the same kind of weekday schedule.
 */
export function nextCommuteArrival(arriveBy: string, now = new Date()) {
  const [hh, mm] = arriveBy.split(":").map(Number)
  for (let offset = 2; offset < 14; offset++) {
    const day = new Date(now.getTime() + offset * 86_400_000)
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: NY_TZ,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
    }).formatToParts(day)
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"))
    const [y, m, d] = [Number(get("year")), Number(get("month")), Number(get("day"))]
    if (weekday >= 2 && weekday <= 4 && !isHoliday(m, d, weekday)) return nyTimeToUtc(y, m, d, hh, mm)
  }
  throw new Error("No commute day found")
}
