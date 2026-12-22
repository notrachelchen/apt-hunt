import { AlertTriangleIcon, ExternalLinkIcon } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { CommutePanel } from "@/components/commute/commute-panel"
import { ListingEmails } from "@/components/email/listing-emails"
import { BuildingPanel } from "@/components/listings/building-panel"
import { HeaderActions, RefreshWhilePending } from "@/components/listings/header-actions"
import { ListingEditor } from "@/components/listings/listing-editor"
import { PhotoCarousel } from "@/components/listings/photo-carousel"
import { ContactsCard, CostsCard } from "@/components/listings/side-cards"
import { ListingMiniMap } from "@/components/map/listing-mini-map"
import { TourPanel } from "@/components/listings/tour-panel"
import { PageHeader } from "@/components/page-header"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { commuteConfigured } from "@/lib/commute"
import { getListingDetail, getSettings, listingLabel } from "@/lib/data/listings"
import { getThreadsForListing } from "@/lib/data/email"
import {
  bathsLabel,
  bedsLabel,
  formatMinutes,
  formatMoney,
  SOURCE_LABELS,
} from "@/lib/listing-fields"

export async function generateMetadata({ params }: PageProps<"/listings/[id]">): Promise<Metadata> {
  const { id } = await params
  const detail = await getListingDetail(id)
  return { title: detail ? listingLabel(detail.listing) : "Listing" }
}

async function ListingDetail({ id, tab }: { id: string; tab: string }) {
  const [detail, settings, threads] = await Promise.all([getListingDetail(id), getSettings(), getThreadsForListing(id)])
  if (!detail) notFound()
  const { listing, photos, contacts, commutes, health } = detail
  const primary = commutes[0]
  const enriching =
    (listing.address != null && listing.lat == null) ||
    (primary != null && primary.commute == null && listing.lat != null && commuteConfigured())

  const facts = [
    bedsLabel(listing.beds),
    bathsLabel(listing.baths),
    listing.sqft ? `${listing.sqft.toLocaleString()} ft²` : null,
    listing.floor != null ? `Floor ${listing.floor}` : null,
    listing.availableDate ? `Available ${new Date(`${listing.availableDate}T12:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : null,
  ].filter(Boolean)
  const unread = threads.filter((t) => t.unread).length

  return (
    <div className="mx-auto grid max-w-7xl gap-6 p-4 md:p-6">
      <RefreshWhilePending pending={enriching} />
      {listing.needsCapture ? (
        <Alert>
          <AlertTriangleIcon />
          <AlertTitle>Only the address was saved</AlertTitle>
          <AlertDescription>
            {SOURCE_LABELS[listing.source]} blocks automatic imports. Open the listing and click Save to AptHunt in the
            Chrome extension to pull in the price, photos and details, or fill them in below.
          </AlertDescription>
          {listing.sourceUrl ? (
            <AlertAction>
              <Button nativeButton={false} size="sm" variant="outline" render={<a href={listing.sourceUrl} target="_blank" rel="noreferrer" />}>
                Open listing
                <ExternalLinkIcon />
              </Button>
            </AlertAction>
          ) : null}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-4">
          <PhotoCarousel listingId={listing.id} photos={photos} />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="grid gap-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-3xl font-semibold tracking-tight tabular-nums">
                  {formatMoney(listing.netEffectiveRent ?? listing.grossRent) ?? "Price unknown"}
                </span>
                {listing.netEffectiveRent && listing.grossRent && listing.netEffectiveRent !== listing.grossRent ? (
                  <span className="text-sm text-muted-foreground">
                    net effective · {formatMoney(listing.grossRent)} gross
                    {listing.concession ? ` · ${listing.concession}` : ""}
                  </span>
                ) : null}
                {listing.brokerFeePayer === "none" || listing.brokerFeePayer === "landlord" ? (
                  <Badge variant="secondary">No fee</Badge>
                ) : null}
                {listing.rentStabilized === "yes" ? <Badge variant="secondary">Rent stabilized</Badge> : null}
              </div>
              <h2 className="text-lg font-medium">{listingLabel(listing)}</h2>
              <p className="text-sm text-muted-foreground">
                {[listing.buildingName, listing.neighborhood, listing.borough].filter(Boolean).join(" · ")}
                {facts.length ? ` — ${facts.join(" · ")}` : ""}
              </p>
            </div>
            <HeaderActions listing={listing} />
          </div>

          <Tabs defaultValue={tab}>
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="emails">
                Emails
                {threads.length ? (
                  <Badge variant={unread ? "default" : "secondary"} className="tabular-nums">
                    {unread || threads.length}
                  </Badge>
                ) : null}
              </TabsTrigger>
              <TabsTrigger value="commute">
                Commute
                {primary?.commute?.durationSec ? (
                  <span className="text-muted-foreground tabular-nums">{formatMinutes(primary.commute.durationSec)}</span>
                ) : null}
              </TabsTrigger>
              <TabsTrigger value="building">Building</TabsTrigger>
              <TabsTrigger value="tour">Tour & notes</TabsTrigger>
            </TabsList>
            <TabsContent value="details" className="mt-2">
              <ListingEditor listing={listing} />
            </TabsContent>
            <TabsContent value="emails" className="mt-2">
              <ListingEmails listing={listing} threads={threads} photo={photos[0] ?? null} />
            </TabsContent>
            <TabsContent value="commute" className="mt-2">
              <CommutePanel
                listingId={listing.id}
                hasLocation={listing.lat != null}
                configured={commuteConfigured()}
                commutes={commutes}
              />
            </TabsContent>
            <TabsContent value="building" className="mt-2">
              <BuildingPanel listing={listing} health={health} />
            </TabsContent>
            <TabsContent value="tour" className="mt-2">
              <TourPanel listing={listing} />
            </TabsContent>
          </Tabs>
        </div>

        <aside className="grid h-fit gap-4 lg:sticky lg:top-20">
          <div className="aspect-[4/3] overflow-hidden rounded-xl border">
            <ListingMiniMap listing={listing} commutes={commutes} />
          </div>
          <CostsCard listing={listing} occupants={settings.occupants} />
          <ContactsCard listingId={listing.id} contacts={contacts} />
        </aside>
      </div>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="mx-auto grid max-w-7xl gap-6 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid gap-4">
        <Skeleton className="aspect-[16/10] rounded-xl" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64" />
      </div>
      <Skeleton className="aspect-[4/3] rounded-xl" />
    </div>
  )
}

export default function ListingPage({ params, searchParams }: PageProps<"/listings/[id]">) {
  return (
    <>
      <PageHeader title="Listing" />
      <Suspense fallback={<DetailSkeleton />}>
        {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
          <ListingDetail id={id} tab={typeof sp.tab === "string" ? sp.tab : "details"} />
        ))}
      </Suspense>
    </>
  )
}
