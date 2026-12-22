import { BugIcon, ExternalLinkIcon, FlameIcon, ShieldAlertIcon, TrainFrontIcon } from "lucide-react"

import { SubwayBullet } from "@/components/subway-bullet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { BuildingHealth, Listing } from "@/lib/db/schema"
import { formatDistance } from "@/lib/listing-fields"
import { sortRoutes } from "@/lib/subway"

function boroughCode(bbl: string) {
  return bbl.slice(0, 1)
}

export function BuildingPanel({ listing, health }: { listing: Listing; health: BuildingHealth | null }) {
  const bbl = listing.bbl
  const links = [
    bbl
      ? {
          label: "HPD Online",
          href: `https://hpdonline.nyc.gov/hpdonline/building/search-results?boroId=${boroughCode(bbl)}&block=${Number(bbl.slice(1, 6))}&lot=${Number(bbl.slice(6))}`,
        }
      : null,
    bbl ? { label: "Who Owns What", href: `https://whoownswhat.justfix.org/bbl/${bbl}` } : null,
    listing.bin ? { label: "DOB building info", href: `https://a810-bisweb.nyc.gov/bisweb/PropertyProfileOverviewServlet?bin=${listing.bin}` } : null,
    listing.address
      ? { label: "Openigloo reviews", href: `https://www.openigloo.com/search?q=${encodeURIComponent(listing.address)}` }
      : null,
    { label: "NYC flood hazard map", href: "https://www.nyc.gov/site/floodmaps/index.page" },
  ].filter((l): l is { label: string; href: string } => l !== null)

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Building record</CardTitle>
          <CardDescription>
            {bbl ? `NYC open data for BBL ${bbl}` : "Available once the address is matched to an NYC building."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {health ? (
            <>
              <HealthRow
                icon={<ShieldAlertIcon />}
                label="Open HPD violations"
                value={`${(health.hpdOpenA ?? 0) + (health.hpdOpenB ?? 0) + (health.hpdOpenC ?? 0)}`}
                detail={`${health.hpdOpenC ?? 0} hazardous (C) · ${health.hpdOpenB ?? 0} B · ${health.hpdOpenA ?? 0} A`}
                bad={(health.hpdOpenC ?? 0) > 0}
              />
              <HealthRow
                icon={<FlameIcon />}
                label="Heat / hot water complaints"
                value={String(health.heatComplaints12m ?? 0)}
                detail="311 complaints, last 12 months"
                bad={(health.heatComplaints12m ?? 0) >= 5}
              />
              <HealthRow
                icon={<BugIcon />}
                label="Bedbug filing"
                value={health.bedbugLatest ? String(health.bedbugLatest.infestedUnits) : "—"}
                detail={
                  health.bedbugLatest
                    ? `Infested units in the ${health.bedbugLatest.filingDate.slice(0, 4)} annual filing`
                    : "No annual filing found"
                }
                bad={(health.bedbugLatest?.infestedUnits ?? 0) > 0}
              />
              <p className="text-xs text-muted-foreground">Updated {health.fetchedAt.toLocaleDateString()}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No building data yet.</p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {links.map((link) => (
              <Button nativeButton={false}
                key={link.label}
                variant="outline"
                size="sm"
                render={<a href={link.href} target="_blank" rel="noreferrer" />}
              >
                {link.label}
                <ExternalLinkIcon />
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Nearby subway</CardTitle>
          <CardDescription>Walking estimates on the street grid.</CardDescription>
        </CardHeader>
        <CardContent>
          {listing.nearbyStations?.length ? (
            <ul className="grid gap-3">
              {listing.nearbyStations.map((s) => (
                <li key={s.id} className="flex items-center gap-3">
                  <TrainFrontIcon className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{s.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {sortRoutes(s.routes).map((r) => (
                        <SubwayBullet key={r} route={r} size="sm" />
                      ))}
                    </div>
                  </div>
                  <div className="text-right text-sm tabular-nums">
                    <div className="font-medium">{s.walkMin} min</div>
                    <div className="text-xs text-muted-foreground">{formatDistance(s.distanceM)}</div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {listing.lat == null ? "Needs a location first." : "No subway station within about 0.6 mi."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function HealthRow({
  icon,
  label,
  value,
  detail,
  bad,
}: {
  icon: React.ReactNode
  label: string
  value: string
  detail: string
  bad: boolean
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-muted-foreground [&_svg]:size-4">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{detail}</div>
      </div>
      <Badge variant={bad ? "destructive" : "secondary"} className="tabular-nums">
        {value}
      </Badge>
    </div>
  )
}
