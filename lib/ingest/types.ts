import type { NewListing } from "@/lib/db/schema"

/** Fields an importer may fill. Everything is optional; later sources only fill gaps. */
export type ListingDraftFields = Omit<
  NewListing,
  "id" | "createdAt" | "updatedAt" | "fieldSources" | "status" | "favorite" | "rating" | "nearbyStations"
>

export type DraftContact = {
  name?: string | null
  email?: string | null
  phone?: string | null
  brokerage?: string | null
}

export type ListingDraft = Partial<ListingDraftFields> & {
  photos?: string[]
  contact?: DraftContact
}

/** Set each field on `target` only if it is still empty there. */
export function fillGaps(target: ListingDraft, source: ListingDraft) {
  for (const [key, value] of Object.entries(source) as [keyof ListingDraft, unknown][]) {
    if (value == null || value === "") continue
    if (key === "photos") {
      const merged = new Set([...(target.photos ?? []), ...(value as string[])])
      target.photos = [...merged]
      continue
    }
    if (key === "contact") {
      target.contact = { ...(value as DraftContact), ...stripEmpty(target.contact ?? {}) }
      continue
    }
    if (key === "amenities" || key === "highlights" || key === "exposure") {
      const merged = new Set([...((target[key] as string[]) ?? []), ...(value as string[])])
      ;(target as Record<string, unknown>)[key] = [...merged]
      continue
    }
    if (key === "utilitiesIncluded") {
      target.utilitiesIncluded = { ...(value as object), ...(target.utilitiesIncluded ?? {}) }
      continue
    }
    const current = target[key]
    if (current == null || current === "") (target as Record<string, unknown>)[key] = value
  }
  return target
}

function stripEmpty<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v != null && v !== "")) as Partial<T>
}

/** First number in a value: 4250, "4,250", "$4,250/mo", "-73.98" (keeps the sign). */
export function toNumber(value: unknown): number | null {
  if (value == null || value === "") return null
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  const match = String(value).match(/-?\d[\d,]*(?:\.\d+)?|-?\.\d+/)
  if (!match) return null
  const n = Number(match[0].replace(/,/g, ""))
  return Number.isFinite(n) ? n : null
}

export function toInt(value: unknown): number | null {
  const n = toNumber(value)
  return n == null ? null : Math.round(n)
}

/** Rent between $500 and $50,000 a month; filters out fees, deposits and sale prices. */
export function plausibleRent(value: unknown): number | null {
  const n = toInt(value)
  return n != null && n >= 500 && n <= 50000 ? n : null
}
