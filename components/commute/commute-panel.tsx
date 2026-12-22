"use client"

import { ArrowRightIcon, BriefcaseIcon, FootprintsIcon, RefreshCwIcon, RepeatIcon, TrainFrontIcon } from "lucide-react"
import Link from "next/link"
import { useState, useTransition } from "react"

import { SubwayBullet } from "@/components/subway-bullet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { refreshCommutes } from "@/lib/actions/listings"
import type { Commute, CommuteRoute, CommuteStep, Place } from "@/lib/db/schema"
import { formatDistance, formatMinutes } from "@/lib/listing-fields"

export function CommutePanel({
  listingId,
  hasLocation,
  configured,
  commutes,
  onRouteChange,
}: {
  listingId: string
  hasLocation: boolean
  configured: boolean
  commutes: { place: Place; commute: Commute | null }[]
  onRouteChange?: (route: CommuteRoute | null) => void
}) {
  const [pending, startTransition] = useTransition()

  if (commutes.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BriefcaseIcon />
          </EmptyMedia>
          <EmptyTitle>Add your office</EmptyTitle>
          <EmptyDescription>Set your office in Settings to see which trains to take and how long it takes.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button nativeButton={false} render={<Link href="/settings#places" />}>Set office</Button>
        </EmptyContent>
      </Empty>
    )
  }

  const refreshButton = (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending || !hasLocation || !configured}
      onClick={() => startTransition(async () => void (await refreshCommutes(listingId)))}
    >
      {pending ? <Spinner /> : <RefreshCwIcon />}
      Refresh
    </Button>
  )

  return (
    <div className="grid gap-4">
      {!configured ? (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          Add a <code className="font-mono text-xs">GOOGLE_MAPS_API_KEY</code> to compute transit directions.
        </p>
      ) : !hasLocation ? (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          This listing has no location yet. Add its street address to compute the commute.
        </p>
      ) : null}
      {commutes.map(({ place, commute }, i) => (
        <CommuteCard
          key={place.id}
          place={place}
          commute={commute}
          action={i === 0 ? refreshButton : null}
          onRouteChange={i === 0 ? onRouteChange : undefined}
        />
      ))}
    </div>
  )
}

function CommuteCard({
  place,
  commute,
  action,
  onRouteChange,
}: {
  place: Place
  commute: Commute | null
  action: React.ReactNode
  onRouteChange?: (route: CommuteRoute | null) => void
}) {
  const routes = commute?.route ? [commute.route, ...(commute.alternatives ?? [])] : []
  const [selected, setSelected] = useState(0)
  const route = routes[selected] ?? null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BriefcaseIcon className="size-4 text-muted-foreground" />
          {place.label}
        </CardTitle>
        <CardDescription>
          Arrive by {place.arriveBy} on a weekday · {place.address}
        </CardDescription>
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        {commute?.error ? <p className="text-sm text-destructive">{commute.error}</p> : null}
        {!commute ? <p className="text-sm text-muted-foreground">Not computed yet.</p> : null}
        {route ? (
          <>
            {routes.length > 1 ? (
              <ToggleGroup
                variant="outline"
                size="sm"
                value={[String(selected)]}
                onValueChange={(v: string[]) => {
                  if (!v.length) return
                  const index = Number(v[0])
                  setSelected(index)
                  onRouteChange?.(routes[index])
                }}
                className="flex-wrap"
              >
                {routes.map((r, i) => (
                  <ToggleGroupItem key={i} value={String(i)} className="gap-1.5">
                    <span className="tabular-nums">{formatMinutes(r.durationSec)}</span>
                    {r.lines.slice(0, 3).map((l, j) => (
                      <SubwayBullet key={j} route={l.name} color={l.color} textColor={l.textColor} size="sm" />
                    ))}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : null}
            <RouteSummary route={route} />
            <RouteTimeline steps={route.steps} />
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}

export function RouteSummary({ route }: { route: CommuteRoute }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Stat label="Door to door" value={formatMinutes(route.durationSec)} />
      <Stat
        label="Walk to station"
        value={route.firstWalkSec ? formatMinutes(route.firstWalkSec) : "—"}
        hint={route.firstWalkM ? (formatDistance(route.firstWalkM) ?? undefined) : undefined}
      />
      <Stat label="Transfers" value={String(route.transfers)} />
      <Stat label="Total walking" value={formatMinutes(route.walkSec)} hint={route.fare ? `Fare ${route.fare}` : undefined} />
    </div>
  )
}

function Stat({ label, value, hint }: { label: string; value: string | null; hint?: string }) {
  return (
    <div className="rounded-lg bg-muted/50 p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value ?? "—"}</div>
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  )
}

export function RouteTimeline({ steps }: { steps: CommuteStep[] }) {
  return (
    <ol className="relative grid gap-0">
      {steps.map((step, i) => (
        <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 ? (
            <span
              className="absolute top-7 bottom-0 left-[13px] w-0.5"
              style={{
                background:
                  step.kind === "transit"
                    ? step.line.color
                    : "repeating-linear-gradient(to bottom, var(--muted-foreground) 0 3px, transparent 3px 7px)",
                opacity: step.kind === "transit" ? 1 : 0.4,
              }}
            />
          ) : null}
          <div className="z-10 flex size-7 shrink-0 items-center justify-center rounded-full bg-background">
            {step.kind === "walk" ? (
              <FootprintsIcon className="size-4 text-muted-foreground" />
            ) : step.line.vehicle === "SUBWAY" || step.line.name.length <= 2 ? (
              <SubwayBullet route={step.line.name} color={step.line.color} textColor={step.line.textColor} size="lg" />
            ) : (
              <TrainFrontIcon className="size-4" />
            )}
          </div>
          <div className="min-w-0 flex-1 pt-0.5 text-sm">
            {step.kind === "walk" ? (
              <div className="text-muted-foreground">
                Walk {formatMinutes(step.durationSec)} · {formatDistance(step.distanceM)}
              </div>
            ) : (
              <div className="grid gap-0.5">
                <div className="flex flex-wrap items-center gap-1.5 font-medium">
                  {step.departureStop}
                  <ArrowRightIcon className="size-3.5 text-muted-foreground" />
                  {step.arrivalStop}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  {step.headsign ? <span>toward {step.headsign}</span> : null}
                  {step.stopCount ? <span>{step.stopCount} stops</span> : null}
                  <span>{formatMinutes(step.durationSec)}</span>
                  {step.departureTime ? (
                    <span>
                      {step.departureTime}–{step.arrivalTime}
                    </span>
                  ) : null}
                </div>
              </div>
            )}
          </div>
          {step.kind === "transit" && i > 0 && steps.slice(0, i).some((s) => s.kind === "transit") ? (
            <Badge variant="secondary" className="h-fit gap-1">
              <RepeatIcon />
              Transfer
            </Badge>
          ) : null}
        </li>
      ))}
    </ol>
  )
}
