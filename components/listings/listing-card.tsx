import { ListingPhoto } from "@/components/listing-photo"
import { FootprintsIcon, MailIcon, StarIcon } from "lucide-react"
import Link from "next/link"

import { StatusBadge } from "@/components/listings/status"
import { SubwayBullet } from "@/components/subway-bullet"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import type { ListingSummary } from "@/lib/data/listings"
import { bathsLabel, bedsLabel, formatMinutes, formatMoney } from "@/lib/listing-fields"

export function listingTitle(l: Pick<ListingSummary, "address" | "unit" | "title">) {
  if (l.address) return l.unit ? `${l.address} #${l.unit}` : l.address
  return l.title ?? "Untitled listing"
}

export function ListingCard({ listing }: { listing: ListingSummary }) {
  const rent = listing.netEffectiveRent ?? listing.grossRent
  const facts = [bedsLabel(listing.beds), bathsLabel(listing.baths), listing.sqft ? `${listing.sqft} ft²` : null].filter(Boolean)

  return (
    <Card className="group/card relative gap-0 overflow-hidden py-0 transition-shadow hover:shadow-md">
      <Link href={`/listings/${listing.id}`} className="absolute inset-0 z-10" aria-label={listingTitle(listing)} />
      <div className="relative aspect-[4/3] bg-muted">
        <ListingPhoto
          src={listing.photo}
          className="size-full transition-transform duration-300 group-hover/card:scale-[1.02]"
        />
        <div className="absolute top-2 left-2 flex gap-1.5">
          <StatusBadge status={listing.status} />
          {listing.needsCapture ? <Badge variant="secondary">Needs details</Badge> : null}
        </div>
        {listing.unreadThreads > 0 ? (
          <Badge className="absolute top-2 right-2 gap-1">
            <MailIcon />
            {listing.unreadThreads}
          </Badge>
        ) : null}
        {listing.favorite ? (
          <StarIcon className="absolute right-2 bottom-2 size-5 fill-amber-400 text-amber-400 drop-shadow" />
        ) : null}
      </div>
      <CardContent className="grid gap-1.5 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-semibold tabular-nums">{formatMoney(rent) ?? "—"}</span>
          {listing.netEffectiveRent && listing.grossRent && listing.netEffectiveRent !== listing.grossRent ? (
            <span className="text-xs text-muted-foreground">net · {formatMoney(listing.grossRent)} gross</span>
          ) : null}
        </div>
        <div className="truncate text-sm font-medium">{listingTitle(listing)}</div>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{[listing.neighborhood, ...facts].filter(Boolean).join(" · ") || "No details yet"}</span>
        </div>
        {listing.commute?.durationSec ? (
          <div className="mt-1 flex items-center gap-1.5 text-xs">
            <span className="font-medium tabular-nums">{formatMinutes(listing.commute.durationSec)}</span>
            <span className="flex items-center gap-0.5">
              {(listing.commute.lines ?? []).slice(0, 4).map((line, i) => (
                <SubwayBullet key={i} route={line.name} color={line.color} textColor={line.textColor} size="sm" />
              ))}
            </span>
            {listing.commute.firstWalkSec ? (
              <span className="ml-auto flex items-center gap-1 text-muted-foreground">
                <FootprintsIcon className="size-3" />
                {formatMinutes(listing.commute.firstWalkSec)}
              </span>
            ) : null}
          </div>
        ) : listing.nearbyStations?.length ? (
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-0.5">
              {listing.nearbyStations[0].routes.slice(0, 5).map((r) => (
                <SubwayBullet key={r} route={r} size="sm" />
              ))}
            </span>
            <span className="truncate">
              {listing.nearbyStations[0].walkMin} min to {listing.nearbyStations[0].name}
            </span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
