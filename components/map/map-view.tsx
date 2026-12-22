"use client"

import { ListingPhoto } from "@/components/listing-photo"
import { FootprintsIcon, SlidersHorizontalIcon, TrainFrontIcon, XIcon } from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"

import { listingTitle } from "@/components/listings/listing-card"
import { StatusBadge } from "@/components/listings/status"
import { AptMap, routeSegments } from "@/components/map/apt-map"
import { SubwayBullet } from "@/components/subway-bullet"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { MapData } from "@/lib/data/listings"
import { bedsLabel, formatMinutes, formatMoney, INACTIVE_STATUSES } from "@/lib/listing-fields"
import { cn } from "@/lib/utils"

type MapListingRow = MapData["listings"][number]

const rent = (l: MapListingRow) => l.netEffectiveRent ?? l.grossRent

function shortMoney(n: number | null) {
  if (n == null) return "?"
  return n >= 10000 ? `$${Math.round(n / 1000)}k` : `$${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
}

export function MapView({ data }: { data: MapData }) {
  const maxRent = Math.max(5000, ...data.listings.map((l) => rent(l) ?? 0))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showSubway, setShowSubway] = useState(true)
  const [showArchived, setShowArchived] = useState(false)
  const [priceCap, setPriceCap] = useState(maxRent)
  const [commuteCap, setCommuteCap] = useState(90)
  const [beds, setBeds] = useState<string[]>([])

  const visible = useMemo(
    () =>
      data.listings.filter((l) => {
        if (!showArchived && INACTIVE_STATUSES.includes(l.status)) return false
        const r = rent(l)
        if (r != null && r > priceCap) return false
        if (l.commute?.durationSec && l.commute.durationSec / 60 > commuteCap) return false
        if (beds.length) {
          const b = l.beds == null ? null : l.beds >= 3 ? "3" : String(Math.floor(l.beds))
          if (!b || !beds.includes(b)) return false
        }
        return true
      }),
    [data.listings, showArchived, priceCap, commuteCap, beds]
  )
  const selected = visible.find((l) => l.id === selectedId) ?? null

  const filters = (
    <div className="grid gap-6">
      <Field>
        <FieldLabel>Max rent: {formatMoney(priceCap)}</FieldLabel>
        <Slider min={1000} max={maxRent} step={100} value={[priceCap]} onValueChange={(v) => setPriceCap(Array.isArray(v) ? v[0] : v)} />
      </Field>
      <Field>
        <FieldLabel>Max commute: {commuteCap >= 90 ? "any" : `${commuteCap} min`}</FieldLabel>
        <Slider min={10} max={90} step={5} value={[commuteCap]} onValueChange={(v) => setCommuteCap(Array.isArray(v) ? v[0] : v)} />
      </Field>
      <Field>
        <FieldLabel>Bedrooms</FieldLabel>
        <ToggleGroup multiple variant="outline" size="sm" value={beds} onValueChange={(v: string[]) => setBeds(v)}>
          <ToggleGroupItem value="0">Studio</ToggleGroupItem>
          <ToggleGroupItem value="1">1</ToggleGroupItem>
          <ToggleGroupItem value="2">2</ToggleGroupItem>
          <ToggleGroupItem value="3">3+</ToggleGroupItem>
        </ToggleGroup>
      </Field>
      <Label className="flex items-center gap-2 font-normal">
        <Switch checked={showSubway} onCheckedChange={setShowSubway} />
        Subway lines
      </Label>
      <Label className="flex items-center gap-2 font-normal">
        <Switch checked={showArchived} onCheckedChange={setShowArchived} />
        Show passed and off-market
      </Label>
    </div>
  )

  return (
    <div className="relative flex h-full min-h-0">
      <aside className="hidden w-80 shrink-0 flex-col border-r lg:flex">
        <div className="flex items-center justify-between border-b px-3 py-2 text-sm">
          <span className="font-medium">
            {visible.length} listing{visible.length === 1 ? "" : "s"}
          </span>
          <FiltersSheet>{filters}</FiltersSheet>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          {visible.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setSelectedId(l.id === selectedId ? null : l.id)}
              className={cn("flex w-full gap-3 border-b px-3 py-2.5 text-left hover:bg-muted/60", l.id === selectedId && "bg-muted")}
            >
              <Thumb src={l.photo} />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-sm font-semibold tabular-nums">{formatMoney(rent(l)) ?? "—"}</span>
                <span className="truncate text-xs">{listingTitle(l)}</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  {l.commute?.durationSec ? (
                    <>
                      <TrainFrontIcon className="size-3" />
                      {formatMinutes(l.commute.durationSec)}
                    </>
                  ) : (
                    [bedsLabel(l.beds), l.neighborhood].filter(Boolean).join(" · ")
                  )}
                </span>
              </span>
            </button>
          ))}
          {data.unlocated ? (
            <p className="p-3 text-xs text-muted-foreground">
              {data.unlocated} listing{data.unlocated === 1 ? " has" : "s have"} no location yet.
            </p>
          ) : null}
        </ScrollArea>
      </aside>

      <div className="relative min-w-0 flex-1">
        <AptMap
          showSubway={showSubway}
          listings={visible.map((l) => ({
            id: l.id,
            lat: l.lat!,
            lng: l.lng!,
            label: shortMoney(rent(l)),
            title: listingTitle(l),
            status: l.status,
          }))}
          places={data.places.map((p) => ({ id: p.id, label: p.label, lat: p.lat, lng: p.lng }))}
          route={selected?.route ? routeSegments(selected.route.steps) : []}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
        <div className="absolute top-3 left-3 lg:hidden">
          <FiltersSheet>{filters}</FiltersSheet>
        </div>
        {selected ? <SelectedCard listing={selected} onClose={() => setSelectedId(null)} /> : null}
      </div>
    </div>
  )
}

function FiltersSheet({ children }: { children: React.ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" size="sm" className="bg-background" />}>
        <SlidersHorizontalIcon />
        Filters
      </SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Narrow down what&apos;s on the map.</SheetDescription>
        </SheetHeader>
        <div className="px-4">{children}</div>
      </SheetContent>
    </Sheet>
  )
}

function Thumb({ src }: { src: string | null }) {
  return <ListingPhoto src={src} className="size-14 shrink-0 rounded-md" />
}

function SelectedCard({ listing, onClose }: { listing: MapListingRow; onClose: () => void }) {
  const route = listing.route
  return (
    <Card className="absolute right-3 bottom-3 left-3 z-10 gap-0 py-0 sm:right-auto sm:w-96">
      <CardContent className="flex gap-3 p-3">
        <Thumb src={listing.photo} />
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold tabular-nums">{formatMoney(rent(listing)) ?? "—"}</span>
            <StatusBadge status={listing.status} />
          </div>
          <Link href={`/listings/${listing.id}`} className="truncate text-sm font-medium hover:underline">
            {listingTitle(listing)}
          </Link>
          <div className="text-xs text-muted-foreground">
            {[bedsLabel(listing.beds), listing.neighborhood].filter(Boolean).join(" · ")}
          </div>
          {route ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium tabular-nums">{formatMinutes(route.durationSec)}</span>
              {route.lines.map((line, i) => (
                <SubwayBullet key={i} route={line.name} color={line.color} textColor={line.textColor} size="sm" />
              ))}
              {route.firstWalkSec ? (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <FootprintsIcon className="size-3" />
                  {formatMinutes(route.firstWalkSec)} to {route.firstStation}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
          <XIcon />
        </Button>
      </CardContent>
    </Card>
  )
}
