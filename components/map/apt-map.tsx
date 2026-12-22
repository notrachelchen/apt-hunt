"use client"

import { BriefcaseIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect } from "react"

import {
  Map,
  MapControls,
  MapGeoJSON,
  MapMarker,
  MapRoute,
  MarkerContent,
  MarkerTooltip,
  useMap,
} from "@/components/ui/map"
import { STATUS_COLORS, type ListingStatus } from "@/lib/listing-fields"
import { cn } from "@/lib/utils"

export type MapListing = {
  id: string
  lat: number
  lng: number
  label: string
  title: string
  status: ListingStatus
}

export type MapPlace = { id: string; label: string; lat: number; lng: number }

export type RouteSegment = { coordinates: [number, number][]; color: string; dashed?: boolean }

const NYC_CENTER: [number, number] = [-73.97, 40.73]

function FitBounds({ points, fitKey }: { points: [number, number][]; fitKey: string }) {
  const { map, isLoaded } = useMap()
  useEffect(() => {
    if (!map || !isLoaded || points.length === 0) return
    if (points.length === 1) {
      map.jumpTo({ center: points[0], zoom: 14.5 })
      return
    }
    const lngs = points.map((p) => p[0])
    const lats = points.map((p) => p[1])
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 60, maxZoom: 15, duration: 0 }
    )
    // Refit only when the set of points changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, isLoaded, fitKey])
  return null
}

export function AptMap({
  listings = [],
  places = [],
  route = [],
  showSubway = false,
  selectedId,
  onSelect,
  className,
  interactive = true,
}: {
  listings?: MapListing[]
  places?: MapPlace[]
  route?: RouteSegment[]
  showSubway?: boolean
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  className?: string
  interactive?: boolean
}) {
  const { resolvedTheme } = useTheme()
  const points: [number, number][] = [
    ...listings.map((l) => [l.lng, l.lat] as [number, number]),
    ...places.map((p) => [p.lng, p.lat] as [number, number]),
  ]
  const fitKey = points.map((p) => p.join(",")).join("|")

  return (
    <Map
      className={cn("size-full", className)}
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      center={NYC_CENTER}
      zoom={11}
      interactive={interactive}
    >
      <FitBounds points={points} fitKey={fitKey} />
      {showSubway ? (
        <MapGeoJSON
          id="subway-lines"
          data="/data/subway-lines.geojson"
          fillPaint={false}
          linePaint={{ "line-color": ["get", "color"], "line-width": 2.5, "line-opacity": 0.75 }}
        />
      ) : null}
      {route.map((segment, i) => (
        <MapRoute
          key={i}
          id={`route-${i}`}
          coordinates={segment.coordinates}
          color={segment.color}
          width={segment.dashed ? 3 : 5}
          opacity={0.9}
          dashArray={segment.dashed ? [1, 1.5] : undefined}
          interactive={false}
        />
      ))}
      {places.map((place) => (
        <MapMarker key={place.id} longitude={place.lng} latitude={place.lat}>
          <MarkerContent>
            <div className="flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-lg">
              <BriefcaseIcon className="size-4" />
            </div>
          </MarkerContent>
          <MarkerTooltip>{place.label}</MarkerTooltip>
        </MapMarker>
      ))}
      {listings.map((listing) => {
        const selected = listing.id === selectedId
        return (
          <MapMarker
            key={listing.id}
            longitude={listing.lng}
            latitude={listing.lat}
            onClick={(e) => {
              e.stopPropagation()
              onSelect?.(selected ? null : listing.id)
            }}
          >
            <MarkerContent className={cn(selected && "z-10")}>
              <div
                className={cn(
                  "rounded-full border-2 px-2 py-0.5 text-xs font-semibold whitespace-nowrap shadow-md transition-transform tabular-nums",
                  selected ? "scale-110 border-foreground bg-foreground text-background" : "bg-background text-foreground"
                )}
                style={selected ? undefined : { borderColor: STATUS_COLORS[listing.status] }}
              >
                {listing.label}
              </div>
            </MarkerContent>
            <MarkerTooltip>{listing.title}</MarkerTooltip>
          </MapMarker>
        )
      })}
      {interactive ? <MapControls position="bottom-right" showZoom showLocate /> : null}
    </Map>
  )
}

/** Route drawn one segment per step: transit in its line color, walks dashed. */
export function routeSegments(
  steps: { kind: "walk" | "transit"; path: [number, number][]; line?: { color: string } }[]
): RouteSegment[] {
  return steps
    .filter((s) => s.path.length > 1)
    .map((s) => ({
      coordinates: s.path,
      color: s.kind === "transit" ? (s.line?.color ?? "#2563eb") : "#71717a",
      dashed: s.kind === "walk",
    }))
}
