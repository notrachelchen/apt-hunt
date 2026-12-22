import type { Amenity, Exposure } from "@/lib/listing-fields"
import { plausibleRent, toInt, toNumber, type ListingDraft } from "@/lib/ingest/types"

const WORD_NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, half: 0.5 }

function num(token: string) {
  return WORD_NUMBERS[token.toLowerCase()] ?? toNumber(token)
}

const AMENITY_PATTERNS: [RegExp, Amenity][] = [
  [/\b(gym|fitness (center|room))\b/i, "gym"],
  [/\broof ?(deck|top|terrace)\b|\brooftop\b/i, "roof_deck"],
  [/\bbike (room|storage)\b/i, "bike_room"],
  [/\bpackage (room|lockers?)\b/i, "package_room"],
  [/\b(storage (room|units?|space)|private storage)\b/i, "storage"],
  [/\bcourtyard\b/i, "courtyard"],
  [/\bswimming pool\b|\bpool\b/i, "pool"],
  [/\b(resident|residents'?) lounge\b|\blounge\b/i, "lounge"],
  [/\bco-?working\b/i, "coworking"],
]

/** Fill gaps from free text: description, page body, or an email. Never overrides. */
export function draftFromText(rawText: string): ListingDraft {
  const text = rawText.replace(/\s+/g, " ")
  const d: ListingDraft = {}

  const netEffective =
    text.match(/net effective(?: rent| price)?(?: of| is|:)?\s*\$\s?([\d,]{3,6})/i) ??
    text.match(/\$\s?([\d,]{3,6})\s*(?:\/\s*mo(?:nth)?\s*)?net effective/i)
  if (netEffective) d.netEffectiveRent = plausibleRent(netEffective[1])

  const gross =
    text.match(/gross (?:rent|price)(?: is|:)?\s*\$\s?([\d,]{3,6})/i) ??
    text.match(/(?<!effective )\b(?:rent|price)(?: is|:)?\s*\$\s?([\d,]{3,6})/i) ??
    text.match(/\$\s?([\d,]{3,6})\s*(?:\/\s*mo(?:nth)?|per month|a month|\/month)\b(?! net effective)/i)
  if (gross) d.grossRent = plausibleRent(gross[1])

  const free = text.match(/\b(\d+(?:\.\d+)?|one|two|three|half)\s+(?:a\s+)?months?\s+(?:of\s+)?free\b/i)
  const lease = text.match(/\b(\d{1,2})[- ]month lease\b/i)
  if (free) d.concession = `${num(free[1])} mo free${lease ? ` on ${lease[1]}-mo lease` : ""}`
  if (lease) d.leaseMonths = toInt(lease[1])

  if (/\bno[- ]fee\b/i.test(text)) d.brokerFeePayer = "none"

  if (/\bstudio\b/i.test(text) && !/\bstudio (space|apartment building)\b/i.test(text)) d.beds = 0
  const beds = text.match(/\b(\d+(?:\.\d)?)\s*(?:bed(?:room)?s?|br|bd)\b/i)
  if (beds) d.beds = toNumber(beds[1])
  const baths = text.match(/\b(\d+(?:\.\d)?)\s*(?:bath(?:room)?s?|ba)\b/i)
  if (baths) d.baths = toNumber(baths[1])
  const sqft = text.match(/\b([\d,]{3,5})\s*(?:sq\.?\s?ft\.?|square feet|ft²|ft2|sf)\b/i)
  if (sqft) d.sqft = toInt(sqft[1])

  if (/washer\s*(?:\/|and|&)\s*dryer in (?:the )?(?:unit|apartment)|in[- ]unit (?:washer|laundry|w\/d)|w\/d in unit/i.test(text))
    d.laundry = "in_unit"
  else if (/laundry (?:room )?in (?:the )?(?:building|bldg)|laundry room|on[- ]site laundry|laundry in bldg/i.test(text))
    d.laundry = "in_building"

  if (/\bdishwasher\b/i.test(text)) d.dishwasher = true

  if (/\b(full[- ]time|24[- ]?(?:hour|hr)|24\/7) (doorman|concierge)\b/i.test(text)) d.doorman = "full_time"
  else if (/\bpart[- ]time (doorman|concierge)\b/i.test(text)) d.doorman = "part_time"
  else if (/\bvirtual (doorman|concierge)\b/i.test(text)) d.doorman = "virtual"

  if (/\bwalk[- ]?up\b/i.test(text)) {
    d.buildingType = "walkup"
    d.elevator = false
  } else if (/\belevator\b/i.test(text)) d.elevator = true

  if (/\blive[- ]in super\b/i.test(text)) d.liveInSuper = true

  if (/\bno pets\b|\bpets not allowed\b/i.test(text)) d.pets = "none"
  else if (/\bcats? (only|ok|allowed)\b/i.test(text) && !/\bdogs?\b/i.test(text)) d.pets = "cats"
  else if (/\bpets? (case[- ]by[- ]case)\b/i.test(text)) d.pets = "case_by_case"
  else if (/\b(pet[- ]friendly|pets? (allowed|ok|welcome)|cats? and dogs? (allowed|ok|welcome))\b/i.test(text))
    d.pets = "cats_dogs"

  if (/\bprivate (balcony)\b|\bbalcony\b/i.test(text)) d.outdoorSpace = "balcony"
  else if (/\bprivate terrace\b|\bterrace\b/i.test(text) && !/roof(top)? terrace/i.test(text)) d.outdoorSpace = "terrace"
  else if (/\b(private )?(backyard|back yard|private yard|private garden)\b/i.test(text)) d.outdoorSpace = "backyard"
  else if (/\bpatio\b/i.test(text)) d.outdoorSpace = "patio"

  const amenities = AMENITY_PATTERNS.filter(([pattern]) => pattern.test(text)).map(([, a]) => a)
  if (amenities.length) d.amenities = amenities

  if (/\bheat (?:and|&) hot water (?:are )?included\b/i.test(text)) d.utilitiesIncluded = { heatHotWater: true }
  if (/\b(all )?utilities included\b/i.test(text))
    d.utilitiesIncluded = { heatHotWater: true, gas: true, electric: true, water: true }

  if (/\bcentral (air|a\/c|ac|heat(ing)? and air)\b/i.test(text)) d.ac = "central"
  else if (/\b(mini[- ]?splits?|split[- ]system|ductless)\b/i.test(text)) d.ac = "mini_split"
  else if (/\bptac\b/i.test(text)) d.ac = "ptac"
  else if (/\bthrough[- ]the[- ]wall|thru[- ]wall\b/i.test(text)) d.ac = "through_wall"

  if (/\binduction\b/i.test(text)) d.stove = "induction"
  else if (/\bgas (stove|range|cooking|cooktop)\b/i.test(text)) d.stove = "gas"
  else if (/\belectric (stove|range|cooktop)\b/i.test(text)) d.stove = "electric"

  if (/\brent[- ]stabilized\b/i.test(text)) d.rentStabilized = "yes"
  if (/\bguarantors? (accepted|welcome|ok)\b|\btheguarantors\b|\binsurent\b|\bleap guarantor\b/i.test(text))
    d.guarantorOk = "yes"
  if (/\b(?<!un)furnished\b/i.test(text) && !/\bunfurnished\b/i.test(text)) d.furnished = true

  const exposures = [...text.matchAll(/\b(north|south|east|west)(?:ern)?[- ](?:facing|exposure)\b/gi)].map(
    (m) => m[1][0].toUpperCase() as Exposure
  )
  if (exposures.length) d.exposure = [...new Set(exposures)]

  const floor = text.match(/\b(\d{1,2})(?:st|nd|rd|th) floor\b/i)
  if (floor) d.floor = toInt(floor[1])

  return d
}
