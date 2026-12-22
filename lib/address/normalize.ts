// NYC-aware address normalization. The same transforms are applied to stored
// addresses and to free text (emails), so "245 East 13th Street, Apt. 4B" and
// "245 E 13th St #4b" both reduce to key "245 e 13 st" + unit "4b".

const ORDINAL_WORDS: Record<string, string> = {
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  tenth: "10",
  eleventh: "11",
  twelfth: "12",
}

const DIRECTIONS: Record<string, string> = {
  east: "e",
  west: "w",
  north: "n",
  south: "s",
}

const SUFFIXES: Record<string, string> = {
  street: "st",
  str: "st",
  avenue: "ave",
  av: "ave",
  place: "pl",
  boulevard: "blvd",
  road: "rd",
  drive: "dr",
  parkway: "pkwy",
  lane: "ln",
  court: "ct",
  terrace: "ter",
  square: "sq",
  plaza: "plz",
  highway: "hwy",
  expressway: "expy",
  turnpike: "tpke",
  saint: "st",
}

// Applied to the lowercased, punctuation-stripped text before token transforms.
const ALIASES: [RegExp, string][] = [
  [/\bb ?way\b/g, "broadway"],
  [/\bavenue of (the )?americas\b/g, "6 ave"],
  [/\bfashion (avenue|ave)\b/g, "7 ave"],
  [/\badam clayton powell( jr)? (boulevard|blvd)\b/g, "7 ave"],
  [/\bacp (boulevard|blvd)\b/g, "7 ave"],
  [/\bfrederick douglass (boulevard|blvd)\b/g, "8 ave"],
  [/\bfdb\b/g, "8 ave"],
  [/\bmalcolm x (boulevard|blvd)\b/g, "lenox ave"],
]

function cleanPunctuation(s: string) {
  return s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[.,;:()"!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function transformToken(token: string) {
  if (ORDINAL_WORDS[token]) return ORDINAL_WORDS[token]
  if (DIRECTIONS[token]) return DIRECTIONS[token]
  if (SUFFIXES[token]) return SUFFIXES[token]
  const ordinal = token.match(/^(\d+)(st|nd|rd|th)$/)
  if (ordinal) return ordinal[1]
  return token
}

/** Normalize arbitrary text (an address or a whole email body) for substring matching. */
export function normalizeText(text: string) {
  let s = cleanPunctuation(text)
  for (const [pattern, replacement] of ALIASES) s = s.replace(pattern, replacement)
  return s.split(" ").map(transformToken).join(" ")
}

const UNIT_PATTERN =
  /(?:\s|,|^)(?:apt|apartment|unit|suite|ste|#|no)\.?\s*#?\s*([a-z0-9]+(?:-[a-z0-9]+)?)\s*$/i

/** Split "245 E 13th St #4B" into street "245 E 13th St" and unit "4B". */
export function splitAddressUnit(full: string): { street: string; unit: string | null } {
  const trimmed = full.trim()
  const match = trimmed.match(UNIT_PATTERN)
  if (!match || match.index === undefined) return { street: trimmed.replace(/,\s*$/, ""), unit: null }
  return {
    street: trimmed.slice(0, match.index).replace(/,\s*$/, "").trim(),
    unit: match[1],
  }
}

export function normalizeUnit(unit: string | null | undefined) {
  if (!unit) return null
  const u = unit
    .toLowerCase()
    .replace(/penthouse/g, "ph")
    .replace(/\b(apt|apartment|unit|suite|ste|no)\b/g, "")
    .replace(/[#\s.-]/g, "")
  return u || null
}

/**
 * Key for the building: "house-number street", e.g. "245 e 13 st" or "37-12 31 ave".
 * City/state/zip after the first comma are dropped.
 */
export function addressKey(street: string | null | undefined) {
  if (!street) return null
  const { street: withoutUnit } = splitAddressUnit(street)
  const firstPart = withoutUnit.split(",")[0]
  const key = normalizeText(firstPart)
  return /^\d/.test(key) ? key : null
}

export type AddressMention = { key: string; unit: string | null; index: number }

const MENTION_UNIT = /^\s*(?:apt|apartment|unit|#|no)?\s*#?\s*(ph[a-z0-9]*|\d{1,3}[a-z]?|[a-z]\d{0,2})\b/

/**
 * Look for a known address key inside normalized text. Returns the unit mentioned right
 * after it, if any ("245 e 13 st #4b" -> unit "4b").
 */
export function findAddressMention(normalizedText: string, key: string): AddressMention | null {
  let from = 0
  while (from <= normalizedText.length) {
    const index = normalizedText.indexOf(key, from)
    if (index === -1) return null
    const before = index === 0 ? " " : normalizedText[index - 1]
    const after = normalizedText[index + key.length] ?? " "
    if (!/[a-z0-9-]/.test(before) && !/[a-z0-9]/.test(after)) {
      const tail = normalizedText.slice(index + key.length, index + key.length + 24)
      const unitMatch = tail.match(MENTION_UNIT)
      return { key, unit: unitMatch ? normalizeUnit(unitMatch[1]) : null, index }
    }
    from = index + 1
  }
  return null
}

/** Parse a street address out of a URL slug like "/building/245-east-13-street-new_york/4b". */
export function addressFromStreetEasyPath(pathname: string): { street: string; unit: string | null } | null {
  const match = pathname.match(/\/building\/([^/]+)(?:\/([^/?#]+))?/)
  if (!match) return null
  const slug = match[1].replace(/-(new_york|brooklyn|queens|bronx|staten_island|manhattan)$/, "")
  const words = slug.split("-")
  // House numbers in Queens keep their hyphen ("37-12-31-avenue"): rejoin two leading numbers.
  let house = words.shift() ?? ""
  if (/^\d+$/.test(house) && /^\d+$/.test(words[0] ?? "") && /^\d+$/.test(words[1] ?? "")) {
    house = `${house}-${words.shift()}`
  }
  if (!/^\d/.test(house)) return null
  const street = [house, ...words]
    .map((w) => (/^\d+$/.test(w) && w !== house ? ordinal(w) : w))
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
  const unit = match[2] && !/^(rental|sale)$/.test(match[2]) ? match[2].toUpperCase() : null
  return { street, unit }
}

export function ordinal(n: string) {
  const num = Number(n)
  const mod100 = num % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  switch (num % 10) {
    case 1:
      return `${n}st`
    case 2:
      return `${n}nd`
    case 3:
      return `${n}rd`
    default:
      return `${n}th`
  }
}
