"use client"

import { ListingPhoto } from "@/components/listing-photo"
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, Columns3Icon, DownloadIcon, StarIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"

import { listingTitle } from "@/components/listings/listing-card"
import { StatusBadge } from "@/components/listings/status"
import { SubwayBullet } from "@/components/subway-bullet"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ListingSummary } from "@/lib/data/listings"
import {
  AC_TYPES,
  BROKER_FEE_PAYERS,
  BUILDING_TYPES,
  DOORMAN,
  INACTIVE_STATUSES,
  LAUNDRY,
  OUTDOOR_SPACES,
  PET_POLICIES,
  STATUS_LABELS,
  bedsLabel,
  formatMinutes,
  formatMoney,
  monthlyPerPerson,
  moveInCost,
} from "@/lib/listing-fields"
import { cn } from "@/lib/utils"

type Row = ListingSummary

type Column = {
  id: string
  group: string
  label: string
  /** Sort/compare value. */
  value: (r: Row, ctx: Ctx) => number | string | null
  /** Cell content; defaults to the value. */
  render?: (r: Row, ctx: Ctx) => React.ReactNode
  /** Plain text for CSV export; defaults to the value. */
  text?: (r: Row, ctx: Ctx) => string | number | null
  /** Highlight the best value in the column. */
  best?: "min" | "max"
  numeric?: boolean
  defaultHidden?: boolean
}

type Ctx = { occupants: number }

const label = <T extends string>(options: readonly { value: T; label: string }[], v: T | null) =>
  v == null ? null : (options.find((o) => o.value === v)?.label ?? v)

const yesNo = (v: boolean | null) => (v == null ? null : v ? "Yes" : "No")

const rent = (r: Row) => r.netEffectiveRent ?? r.grossRent

const COLUMNS: Column[] = [
  { id: "status", group: "Tracking", label: "Status", value: (r) => STATUS_LABELS[r.status], render: (r) => <StatusBadge status={r.status} /> },
  {
    id: "rating",
    group: "Tracking",
    label: "Rating",
    value: (r) => r.rating,
    best: "max",
    numeric: true,
    render: (r) =>
      r.rating ? (
        <span className="flex items-center gap-0.5">
          {r.rating}
          <StarIcon className="size-3.5 fill-amber-400 text-amber-400" />
        </span>
      ) : null,
  },
  { id: "rent", group: "Cost", label: "Rent (net)", value: rent, best: "min", numeric: true, render: (r) => formatMoney(rent(r)) },
  { id: "gross", group: "Cost", label: "Gross rent", value: (r) => r.grossRent, numeric: true, render: (r) => formatMoney(r.grossRent), defaultHidden: true },
  {
    id: "perPerson",
    group: "Cost",
    label: "Per person / mo",
    value: (r, { occupants }) => monthlyPerPerson(r, occupants),
    best: "min",
    numeric: true,
    render: (r, { occupants }) => formatMoney(monthlyPerPerson(r, occupants)),
  },
  { id: "moveIn", group: "Cost", label: "Due at signing", value: (r) => moveInCost(r), best: "min", numeric: true, render: (r) => formatMoney(moveInCost(r)) },
  { id: "fee", group: "Cost", label: "Broker fee", value: (r) => label(BROKER_FEE_PAYERS, r.brokerFeePayer) },
  { id: "concession", group: "Cost", label: "Concession", value: (r) => r.concession, defaultHidden: true },
  { id: "lease", group: "Cost", label: "Lease", value: (r) => r.leaseMonths, numeric: true, render: (r) => (r.leaseMonths ? `${r.leaseMonths} mo` : null), defaultHidden: true },
  { id: "stabilized", group: "Cost", label: "Rent stabilized", value: (r) => (r.rentStabilized === "unknown" ? null : r.rentStabilized), defaultHidden: true },
  { id: "beds", group: "Apartment", label: "Beds", value: (r) => r.beds, best: "max", numeric: true, render: (r) => bedsLabel(r.beds) },
  { id: "baths", group: "Apartment", label: "Baths", value: (r) => r.baths, best: "max", numeric: true },
  { id: "sqft", group: "Apartment", label: "Sq ft", value: (r) => r.sqft, best: "max", numeric: true, render: (r) => r.sqft?.toLocaleString() },
  {
    id: "ppsf",
    group: "Apartment",
    label: "$ / sq ft / yr",
    value: (r) => (r.sqft && rent(r) ? Math.round(((rent(r) ?? 0) * 12) / r.sqft) : null),
    best: "min",
    numeric: true,
    render: (r) => (r.sqft && rent(r) ? `$${Math.round(((rent(r) ?? 0) * 12) / r.sqft)}` : null),
    defaultHidden: true,
  },
  { id: "floor", group: "Apartment", label: "Floor", value: (r) => r.floor, numeric: true, defaultHidden: true },
  { id: "outdoor", group: "Apartment", label: "Outdoor", value: (r) => label(OUTDOOR_SPACES, r.outdoorSpace) },
  { id: "available", group: "Apartment", label: "Available", value: (r) => r.availableDate },
  {
    id: "commute",
    group: "Commute",
    label: "Commute",
    value: (r) => r.commute?.durationSec ?? null,
    best: "min",
    numeric: true,
    render: (r) => formatMinutes(r.commute?.durationSec),
    text: (r) => (r.commute?.durationSec ? Math.round(r.commute.durationSec / 60) : null),
  },
  {
    id: "lines",
    group: "Commute",
    label: "Trains",
    value: (r) => r.commute?.lines?.map((l) => l.name).join(" ") ?? null,
    render: (r) => (
      <span className="flex gap-0.5">
        {(r.commute?.lines ?? []).map((l, i) => (
          <SubwayBullet key={i} route={l.name} color={l.color} textColor={l.textColor} size="sm" />
        ))}
      </span>
    ),
  },
  {
    id: "walk",
    group: "Commute",
    label: "Walk to train",
    value: (r) => r.commute?.firstWalkSec ?? (r.nearbyStations?.[0] ? r.nearbyStations[0].walkMin * 60 : null),
    best: "min",
    numeric: true,
    render: (r) => formatMinutes(r.commute?.firstWalkSec ?? (r.nearbyStations?.[0] ? r.nearbyStations[0].walkMin * 60 : null)),
    text: (r) => r.commute?.firstWalkSec ? Math.round(r.commute.firstWalkSec / 60) : (r.nearbyStations?.[0]?.walkMin ?? null),
  },
  { id: "transfers", group: "Commute", label: "Transfers", value: (r) => r.commute?.transfers ?? null, best: "min", numeric: true },
  { id: "station", group: "Commute", label: "Nearest station", value: (r) => r.nearbyStations?.[0]?.name ?? null, defaultHidden: true },
  { id: "laundry", group: "Features", label: "Laundry", value: (r) => label(LAUNDRY, r.laundry) },
  { id: "dishwasher", group: "Features", label: "Dishwasher", value: (r) => yesNo(r.dishwasher) },
  { id: "ac", group: "Features", label: "A/C", value: (r) => label(AC_TYPES, r.ac) },
  { id: "heat", group: "Features", label: "Heat incl.", value: (r) => yesNo(r.utilitiesIncluded.heatHotWater ?? null) },
  { id: "building", group: "Building", label: "Building", value: (r) => label(BUILDING_TYPES, r.buildingType) },
  { id: "elevator", group: "Building", label: "Elevator", value: (r) => yesNo(r.elevator) },
  { id: "doorman", group: "Building", label: "Doorman", value: (r) => label(DOORMAN, r.doorman), defaultHidden: true },
  { id: "pets", group: "Building", label: "Pets", value: (r) => label(PET_POLICIES, r.pets) },
  { id: "neighborhood", group: "Location", label: "Neighborhood", value: (r) => r.neighborhood },
  { id: "emails", group: "Tracking", label: "Emails", value: (r) => r.threadCount, numeric: true, defaultHidden: true },
]

const GROUPS = [...new Set(COLUMNS.map((c) => c.group))]
const STORAGE_KEY = "apthunt.compare.columns"

function csvEscape(v: unknown) {
  const s = v == null ? "" : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function CompareTable({ listings, occupants }: { listings: Row[]; occupants: number }) {
  const router = useRouter()
  const ctx: Ctx = { occupants }
  const [scope, setScope] = useState<"active" | "all">("active")
  const [sort, setSort] = useState<{ id: string; dir: "asc" | "desc" } | null>({ id: "rent", dir: "asc" })
  const [hidden, setHidden] = useState<string[]>(COLUMNS.filter((c) => c.defaultHidden).map((c) => c.id))

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring a per-browser preference after hydration
      if (saved) setHidden(JSON.parse(saved))
    } catch {
      // Storage unavailable; keep defaults.
    }
  }, [])

  const toggle = (id: string) =>
    setHidden((prev) => {
      const next = prev.includes(id) ? prev.filter((h) => h !== id) : [...prev, id]
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Storage unavailable; the choice lasts for this visit.
      }
      return next
    })

  const columns = COLUMNS.filter((c) => !hidden.includes(c.id))
  const rows = useMemo(() => {
    const filtered = scope === "active" ? listings.filter((l) => !INACTIVE_STATUSES.includes(l.status)) : listings
    if (!sort) return filtered
    const col = COLUMNS.find((c) => c.id === sort.id)
    if (!col) return filtered
    return [...filtered].sort((a, b) => {
      const va = col.value(a, ctx)
      const vb = col.value(b, ctx)
      if (va == null && vb == null) return 0
      if (va == null) return 1
      if (vb == null) return -1
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb))
      return sort.dir === "asc" ? cmp : -cmp
    })
    // ctx is derived from occupants
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings, scope, sort, occupants])

  const best = useMemo(() => {
    const result: Record<string, number> = {}
    for (const col of COLUMNS) {
      if (!col.best) continue
      const values = rows.map((r) => col.value(r, ctx)).filter((v): v is number => typeof v === "number")
      if (values.length >= 2 && new Set(values).size > 1) result[col.id] = col.best === "min" ? Math.min(...values) : Math.max(...values)
    }
    return result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, occupants])

  const exportCsv = () => {
    const header = ["Address", "Link", ...columns.map((c) => c.label)]
    const lines = rows.map((r) => [
      listingTitle(r),
      r.sourceUrl ?? "",
      ...columns.map((c) => (c.text ?? c.value)(r, ctx)),
    ])
    const csv = [header, ...lines].map((line) => line.map(csvEscape).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
    const a = Object.assign(document.createElement("a"), { href: url, download: `apthunt-${new Date().toISOString().slice(0, 10)}.csv` })
    a.click()
    URL.revokeObjectURL(url)
  }

  const sortBy = (id: string) =>
    setSort((prev) => (prev?.id !== id ? { id, dir: "asc" } : prev.dir === "asc" ? { id, dir: "desc" } : null))

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={scope} onValueChange={(v) => setScope(v as "active" | "all")}>
          <TabsList>
            <TabsTrigger value="active">Active</TabsTrigger>
            <TabsTrigger value="all">All</TabsTrigger>
          </TabsList>
        </Tabs>
        <span className="text-sm text-muted-foreground">{rows.length} listings · best in each column highlighted</span>
        <div className="ml-auto flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <Columns3Icon />
              Columns
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-96 w-56">
              {GROUPS.map((group, i) => (
                <DropdownMenuGroup key={group}>
                  {i > 0 ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuLabel>{group}</DropdownMenuLabel>
                  {COLUMNS.filter((c) => c.group === group).map((c) => (
                    <DropdownMenuCheckboxItem
                      key={c.id}
                      checked={!hidden.includes(c.id)}
                      onCheckedChange={() => toggle(c.id)}
                      closeOnClick={false}
                    >
                      {c.label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <DownloadIcon />
            CSV
          </Button>
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted hover:bg-muted">
              <TableHead className="sticky left-0 z-10 min-w-64 bg-muted">Listing</TableHead>
              {columns.map((c) => (
                <TableHead key={c.id} className={cn("whitespace-nowrap", c.numeric && "text-right")}>
                  <button
                    type="button"
                    onClick={() => sortBy(c.id)}
                    className={cn("inline-flex items-center gap-1 hover:text-foreground", c.numeric && "flex-row-reverse")}
                  >
                    {c.label}
                    {sort?.id === c.id ? (
                      sort.dir === "asc" ? (
                        <ArrowUpIcon className="size-3.5" />
                      ) : (
                        <ArrowDownIcon className="size-3.5" />
                      )
                    ) : (
                      <ArrowUpDownIcon className="size-3.5 opacity-30" />
                    )}
                  </button>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length + 1} className="h-24 text-center text-muted-foreground">
                  No listings to compare yet.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id} className="group/row cursor-pointer" onClick={() => router.push(`/listings/${r.id}`)}>
                  <TableCell className="sticky left-0 z-10 bg-background group-hover/row:bg-muted">
                    <div className="flex items-center gap-2.5">
                      <ListingPhoto src={r.photo} className="size-10 shrink-0 rounded-md" />
                      <span className="max-w-52 truncate font-medium">{listingTitle(r)}</span>
                    </div>
                  </TableCell>
                  {columns.map((c) => {
                    const v = c.value(r, ctx)
                    const isBest = best[c.id] !== undefined && v === best[c.id]
                    return (
                      <TableCell
                        key={c.id}
                        className={cn(
                          "whitespace-nowrap",
                          c.numeric && "text-right tabular-nums",
                          isBest && "font-semibold text-emerald-700 dark:text-emerald-400"
                        )}
                      >
                        {(c.render ? c.render(r, ctx) : v) ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
