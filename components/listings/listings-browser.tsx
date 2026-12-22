"use client"

import { BuildingIcon, SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { AddListingDialog } from "@/components/listings/add-listing-dialog"
import { ListingCard, listingTitle } from "@/components/listings/listing-card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ListingSummary } from "@/lib/data/listings"
import { INACTIVE_STATUSES, type ListingStatus } from "@/lib/listing-fields"

const GROUPS: { value: string; label: string; statuses: ListingStatus[] | null }[] = [
  { value: "active", label: "Active", statuses: null },
  { value: "new", label: "Saved", statuses: ["saved", "contacted"] },
  { value: "touring", label: "Touring", statuses: ["tour_scheduled", "toured"] },
  { value: "applying", label: "Applying", statuses: ["applying", "applied", "approved", "signed"] },
  { value: "archived", label: "Archived", statuses: INACTIVE_STATUSES },
]

const SORTS = [
  { value: "updated", label: "Recently updated" },
  { value: "rent", label: "Rent: low to high" },
  { value: "commute", label: "Shortest commute" },
  { value: "rating", label: "Highest rated" },
]

export function ListingsBrowser({ listings }: { listings: ListingSummary[] }) {
  const [group, setGroup] = useState("active")
  const [sort, setSort] = useState("updated")
  const [query, setQuery] = useState("")

  const visible = useMemo(() => {
    const statuses = GROUPS.find((g) => g.value === group)?.statuses
    const q = query.trim().toLowerCase()
    const filtered = listings.filter((l) => {
      if (statuses ? !statuses.includes(l.status) : INACTIVE_STATUSES.includes(l.status)) return false
      if (!q) return true
      return [listingTitle(l), l.neighborhood, l.borough, l.buildingName, l.notes].some((v) => v?.toLowerCase().includes(q))
    })
    const rent = (l: ListingSummary) => l.netEffectiveRent ?? l.grossRent ?? Infinity
    const sorters: Record<string, (a: ListingSummary, b: ListingSummary) => number> = {
      updated: (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
      rent: (a, b) => rent(a) - rent(b),
      commute: (a, b) => (a.commute?.durationSec ?? Infinity) - (b.commute?.durationSec ?? Infinity),
      rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(b.favorite) - Number(a.favorite),
    }
    return filtered.sort(sorters[sort])
  }, [listings, group, sort, query])

  if (listings.length === 0) {
    return (
      <Empty className="mt-10">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BuildingIcon />
          </EmptyMedia>
          <EmptyTitle>No listings yet</EmptyTitle>
          <EmptyDescription>
            Paste a listing link, or use the Chrome extension&apos;s Save to AptHunt button while browsing StreetEasy.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <AddListingDialog />
        </EmptyContent>
      </Empty>
    )
  }

  const counts = Object.fromEntries(
    GROUPS.map((g) => [
      g.value,
      listings.filter((l) => (g.statuses ? g.statuses.includes(l.status) : !INACTIVE_STATUSES.includes(l.status))).length,
    ])
  )

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={group} onValueChange={(v) => setGroup(String(v))}>
          <TabsList>
            {GROUPS.map((g) => (
              <TabsTrigger key={g.value} value={g.value}>
                {g.label}
                <span className="text-muted-foreground tabular-nums">{counts[g.value]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="ml-auto flex w-full items-center gap-2 sm:w-auto">
          <InputGroup className="sm:w-56">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </InputGroup>
          <Select items={SORTS} value={sort} onValueChange={(v) => setSort(String(v))}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {visible.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {visible.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      ) : (
        <p className="py-16 text-center text-sm text-muted-foreground">Nothing here.</p>
      )}
    </div>
  )
}
