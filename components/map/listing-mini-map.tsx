"use client"

import { AptMap, routeSegments } from "@/components/map/apt-map"
import type { Commute, Listing, Place } from "@/lib/db/schema"
import { formatMoney } from "@/lib/listing-fields"

export function ListingMiniMap({
  listing,
  commutes,
}: {
  listing: Listing
  commutes: { place: Place; commute: Commute | null }[]
}) {
  if (listing.lat == null || listing.lng == null) {
    return (
      <div className="flex size-full items-center justify-center bg-muted p-6 text-center text-sm text-muted-foreground">
        No location yet. Add the street address to place it on the map.
      </div>
    )
  }
  const primary = commutes[0]
  return (
    <AptMap
      showSubway
      listings={[
        {
          id: listing.id,
          lat: listing.lat,
          lng: listing.lng,
          label: formatMoney(listing.netEffectiveRent ?? listing.grossRent) ?? "Here",
          title: listing.address ?? "",
          status: listing.status,
        },
      ]}
      places={primary ? [{ id: primary.place.id, label: primary.place.label, lat: primary.place.lat, lng: primary.place.lng }] : []}
      route={primary?.commute?.route ? routeSegments(primary.commute.route.steps) : []}
      selectedId={listing.id}
    />
  )
}
