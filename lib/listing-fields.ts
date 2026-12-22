// Option lists for listing attributes. Shared by the DB schema types, forms,
// badges and the compare table so labels stay consistent everywhere.

type Options<T extends string> = readonly { value: T; label: string }[]

function labelsOf<T extends string>(options: Options<T>) {
  return Object.fromEntries(options.map((o) => [o.value, o.label])) as Record<T, string>
}

export const LISTING_STATUSES = [
  { value: "saved", label: "Saved" },
  { value: "contacted", label: "Contacted" },
  { value: "tour_scheduled", label: "Tour scheduled" },
  { value: "toured", label: "Toured" },
  { value: "applying", label: "Applying" },
  { value: "applied", label: "Applied" },
  { value: "approved", label: "Approved" },
  { value: "signed", label: "Signed" },
  { value: "rejected", label: "Rejected" },
  { value: "passed", label: "Passed" },
  { value: "off_market", label: "Off market" },
] as const satisfies Options<string>
export type ListingStatus = (typeof LISTING_STATUSES)[number]["value"]
export const STATUS_LABELS = labelsOf(LISTING_STATUSES)
export const INACTIVE_STATUSES: ListingStatus[] = ["rejected", "passed", "off_market"]

export const LISTING_SOURCES = [
  { value: "streeteasy", label: "StreetEasy" },
  { value: "zillow", label: "Zillow" },
  { value: "renthop", label: "RentHop" },
  { value: "apartments", label: "Apartments.com" },
  { value: "craigslist", label: "Craigslist" },
  { value: "listingsproject", label: "Listings Project" },
  { value: "facebook", label: "Facebook" },
  { value: "other", label: "Other" },
] as const satisfies Options<string>
export type ListingSource = (typeof LISTING_SOURCES)[number]["value"]
export const SOURCE_LABELS = labelsOf(LISTING_SOURCES)

export const TRI_STATE = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "unknown", label: "Unknown" },
] as const satisfies Options<string>
export type TriState = (typeof TRI_STATE)[number]["value"]

// FARE Act (June 11, 2025): the landlord pays the broker the landlord hired.
export const BROKER_FEE_PAYERS = [
  { value: "none", label: "No fee" },
  { value: "landlord", label: "Landlord pays" },
  { value: "tenant", label: "Tenant pays" },
] as const satisfies Options<string>
export type BrokerFeePayer = (typeof BROKER_FEE_PAYERS)[number]["value"]

export const LAYOUTS = [
  { value: "true", label: "True bedrooms" },
  { value: "flex", label: "Flex / convertible" },
  { value: "railroad", label: "Railroad" },
  { value: "loft", label: "Loft" },
] as const satisfies Options<string>
export type Layout = (typeof LAYOUTS)[number]["value"]

export const LAUNDRY = [
  { value: "in_unit", label: "In unit" },
  { value: "in_building", label: "In building" },
  { value: "none", label: "None" },
] as const satisfies Options<string>
export type Laundry = (typeof LAUNDRY)[number]["value"]

export const STOVES = [
  { value: "gas", label: "Gas" },
  { value: "electric", label: "Electric" },
  { value: "induction", label: "Induction" },
] as const satisfies Options<string>
export type Stove = (typeof STOVES)[number]["value"]

export const AC_TYPES = [
  { value: "central", label: "Central" },
  { value: "mini_split", label: "Mini-split" },
  { value: "ptac", label: "PTAC" },
  { value: "through_wall", label: "Through-wall" },
  { value: "window", label: "Window units" },
  { value: "none", label: "None" },
] as const satisfies Options<string>
export type AcType = (typeof AC_TYPES)[number]["value"]

export const HEAT_TYPES = [
  { value: "radiator", label: "Radiator / steam" },
  { value: "forced_air", label: "Forced air" },
  { value: "baseboard", label: "Baseboard" },
  { value: "radiant", label: "Radiant floor" },
  { value: "heat_pump", label: "Heat pump" },
] as const satisfies Options<string>
export type HeatType = (typeof HEAT_TYPES)[number]["value"]

export const HEAT_CONTROL = [
  { value: "tenant", label: "Tenant controls" },
  { value: "landlord", label: "Landlord controls" },
] as const satisfies Options<string>
export type HeatControl = (typeof HEAT_CONTROL)[number]["value"]

export const OUTDOOR_SPACES = [
  { value: "none", label: "None" },
  { value: "balcony", label: "Balcony" },
  { value: "terrace", label: "Terrace" },
  { value: "patio", label: "Patio" },
  { value: "backyard", label: "Backyard" },
  { value: "shared_roof", label: "Shared roof" },
] as const satisfies Options<string>
export type OutdoorSpace = (typeof OUTDOOR_SPACES)[number]["value"]

export const EXPOSURES = [
  { value: "N", label: "North" },
  { value: "S", label: "South" },
  { value: "E", label: "East" },
  { value: "W", label: "West" },
] as const satisfies Options<string>
export type Exposure = (typeof EXPOSURES)[number]["value"]

export const BUILDING_TYPES = [
  { value: "walkup", label: "Walk-up" },
  { value: "elevator", label: "Elevator" },
  { value: "brownstone", label: "Brownstone / townhouse" },
  { value: "new_dev", label: "New development" },
  { value: "prewar", label: "Pre-war" },
] as const satisfies Options<string>
export type BuildingType = (typeof BUILDING_TYPES)[number]["value"]

export const DOORMAN = [
  { value: "none", label: "None" },
  { value: "virtual", label: "Virtual" },
  { value: "part_time", label: "Part-time" },
  { value: "full_time", label: "Full-time" },
] as const satisfies Options<string>
export type Doorman = (typeof DOORMAN)[number]["value"]

export const PET_POLICIES = [
  { value: "cats_dogs", label: "Cats & dogs" },
  { value: "cats", label: "Cats only" },
  { value: "case_by_case", label: "Case by case" },
  { value: "none", label: "No pets" },
] as const satisfies Options<string>
export type PetPolicy = (typeof PET_POLICIES)[number]["value"]

export const AMENITIES = [
  { value: "gym", label: "Gym" },
  { value: "roof_deck", label: "Roof deck" },
  { value: "bike_room", label: "Bike room" },
  { value: "package_room", label: "Package room" },
  { value: "storage", label: "Storage" },
  { value: "courtyard", label: "Courtyard" },
  { value: "pool", label: "Pool" },
  { value: "lounge", label: "Lounge" },
  { value: "coworking", label: "Co-working" },
] as const satisfies Options<string>
export type Amenity = (typeof AMENITIES)[number]["value"]

// Trash is always landlord-paid in NYC, so it isn't tracked.
export const UTILITIES = [
  { value: "heatHotWater", label: "Heat & hot water" },
  { value: "gas", label: "Cooking gas" },
  { value: "electric", label: "Electricity" },
  { value: "water", label: "Water" },
  { value: "internet", label: "Internet" },
] as const satisfies Options<string>
export type Utility = (typeof UTILITIES)[number]["value"]
export type UtilitiesIncluded = Partial<Record<Utility, boolean>>

export const TOUR_CHECKS = [
  { value: "waterPressure", label: "Water pressure & hot water" },
  { value: "cellSignal", label: "Cell signal" },
  { value: "outlets", label: "Enough outlets" },
  { value: "pests", label: "No signs of pests" },
  { value: "noise", label: "Noise level OK" },
  { value: "light", label: "Natural light" },
  { value: "closets", label: "Closet space" },
  { value: "smells", label: "No smells / mold" },
  { value: "windows", label: "Windows open & seal" },
  { value: "appliances", label: "Appliances work" },
] as const satisfies Options<string>
export type TourCheck = (typeof TOUR_CHECKS)[number]["value"]
export type TourChecklist = Partial<Record<TourCheck, boolean>>

export type Disclosures = {
  bedbugHistory?: boolean
  floodHistory?: boolean
}

export const BOROUGHS = ["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"] as const

export function bedsLabel(beds: number | null | undefined) {
  if (beds == null) return null
  if (beds === 0) return "Studio"
  return `${beds} bd`
}

export function bathsLabel(baths: number | null | undefined) {
  if (baths == null) return null
  return `${baths} ba`
}

export function formatMoney(n: number | null | undefined) {
  if (n == null) return null
  return `$${n.toLocaleString("en-US")}`
}

/** Status colors: hex for map pins, shared with the badge dot. */
export const STATUS_COLORS: Record<ListingStatus, string> = {
  saved: "#64748b",
  contacted: "#0ea5e9",
  tour_scheduled: "#8b5cf6",
  toured: "#6366f1",
  applying: "#f59e0b",
  applied: "#f97316",
  approved: "#10b981",
  signed: "#16a34a",
  rejected: "#ef4444",
  passed: "#a1a1aa",
  off_market: "#a1a1aa",
}

export function formatMinutes(sec: number | null | undefined) {
  if (sec == null) return null
  const min = Math.round(sec / 60)
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)} h ${min % 60} min`
}

export function formatDistance(m: number | null | undefined) {
  if (m == null) return null
  const miles = m / 1609.34
  return miles < 0.1 ? `${Math.round(m * 3.281)} ft` : `${miles.toFixed(miles < 1 ? 2 : 1)} mi`
}

/**
 * Up-front cost to sign: first month + deposit + broker fee (only if the tenant pays)
 * + application fee.
 */
export function moveInCost(l: {
  grossRent: number | null
  deposit: number | null
  brokerFee: number | null
  brokerFeePayer: BrokerFeePayer | null
  appFee: number | null
  petFee: number | null
}) {
  if (l.grossRent == null) return null
  const brokerFee = l.brokerFeePayer === "tenant" ? (l.brokerFee ?? 0) : 0
  return l.grossRent + (l.deposit ?? l.grossRent) + brokerFee + (l.appFee ?? 20) + (l.petFee ?? 0)
}

/** Monthly cost per person: (net effective or gross rent + fees + est. utilities) / occupants. */
export function monthlyPerPerson(
  l: {
    grossRent: number | null
    netEffectiveRent: number | null
    amenityFee: number | null
    petRent: number | null
    estUtilities: number | null
  },
  occupants: number
) {
  const rent = l.netEffectiveRent ?? l.grossRent
  if (rent == null) return null
  const total = rent + (l.amenityFee ?? 0) + (l.petRent ?? 0) + (l.estUtilities ?? 0)
  return Math.round(total / Math.max(1, occupants))
}
