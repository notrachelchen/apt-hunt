import type { Metadata } from "next"
import { Suspense } from "react"

import { AddListingDialog } from "@/components/listings/add-listing-dialog"
import { ListingsBrowser } from "@/components/listings/listings-browser"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { getListingSummaries } from "@/lib/data/listings"

export const metadata: Metadata = { title: "Listings" }

async function Listings() {
  const listings = await getListingSummaries()
  return <ListingsBrowser listings={listings} />
}

function ListingsSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-8 w-96 max-w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/3.6] rounded-xl" />
        ))}
      </div>
    </div>
  )
}

export default function ListingsPage() {
  return (
    <>
      <PageHeader title="Listings">
        <AddListingDialog />
      </PageHeader>
      <div className="p-4 md:p-6">
        <Suspense fallback={<ListingsSkeleton />}>
          <Listings />
        </Suspense>
      </div>
    </>
  )
}
