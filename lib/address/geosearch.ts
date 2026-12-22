import "server-only"

const GEOSEARCH = "https://geosearch.planninglabs.nyc/v2"

export type GeocodeResult = {
  lat: number
  lng: number
  label: string
  borough: string | null
  neighborhood: string | null
  zip: string | null
  bbl: string | null
  bin: string | null
  source: "geosearch" | "google"
}

type GeoSearchFeature = {
  geometry: { coordinates: [number, number] }
  properties: {
    label: string
    name?: string
    borough?: string
    neighbourhood?: string
    postalcode?: string
    confidence?: number
    addendum?: { pad?: { bbl?: string; bin?: string } }
  }
}

function fromFeature(f: GeoSearchFeature): GeocodeResult {
  return {
    lng: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
    label: f.properties.label,
    borough: f.properties.borough ?? null,
    neighborhood: f.properties.neighbourhood ?? null,
    zip: f.properties.postalcode ?? null,
    bbl: f.properties.addendum?.pad?.bbl ?? null,
    // BINs ending in 000000 are placeholders for unassigned buildings.
    bin: f.properties.addendum?.pad?.bin?.match(/^\d000000$/) ? null : (f.properties.addendum?.pad?.bin ?? null),
    source: "geosearch",
  }
}

/** NYC Planning GeoSearch: free, no key, returns BBL/BIN. Only covers the five boroughs. */
export async function geosearch(text: string): Promise<GeocodeResult | null> {
  const url = `${GEOSEARCH}/search?size=1&text=${encodeURIComponent(text)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (!res?.ok) return null
  const data = (await res.json()) as { features?: GeoSearchFeature[] }
  const feature = data.features?.[0]
  if (!feature || (feature.properties.confidence ?? 1) < 0.6) return null
  return fromFeature(feature)
}

export async function geosearchAutocomplete(text: string): Promise<GeocodeResult[]> {
  const url = `${GEOSEARCH}/autocomplete?text=${encodeURIComponent(text)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (!res?.ok) return []
  const data = (await res.json()) as { features?: GeoSearchFeature[] }
  return (data.features ?? []).slice(0, 8).map(fromFeature)
}

/** Fallback for addresses outside NYC (an office in Jersey City, say). */
export async function googleGeocode(text: string): Promise<GeocodeResult | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY
  if (!key) return null
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(text)}&key=${key}`
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (!res?.ok) return null
  const data = (await res.json()) as {
    results?: {
      formatted_address: string
      geometry: { location: { lat: number; lng: number } }
      address_components: { long_name: string; types: string[] }[]
    }[]
  }
  const r = data.results?.[0]
  if (!r) return null
  const component = (type: string) => r.address_components.find((c) => c.types.includes(type))?.long_name ?? null
  return {
    lat: r.geometry.location.lat,
    lng: r.geometry.location.lng,
    label: r.formatted_address,
    borough: component("sublocality_level_1"),
    neighborhood: component("neighborhood"),
    zip: component("postal_code"),
    bbl: null,
    bin: null,
    source: "google",
  }
}

export async function geocode(text: string): Promise<GeocodeResult | null> {
  return (await geosearch(text)) ?? (await googleGeocode(text))
}
