import type { Metadata } from "next"
import { Suspense } from "react"

import { MapView } from "@/components/map/map-view"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { getMapData } from "@/lib/data/listings"

export const metadata: Metadata = { title: "Map" }

async function MapContent() {
  const data = await getMapData()
  return <MapView data={data} />
}

export default function MapPage() {
  return (
    <div className="flex h-svh flex-col">
      <PageHeader title="Map" />
      <div className="min-h-0 flex-1">
        <Suspense fallback={<Skeleton className="size-full rounded-none" />}>
          <MapContent />
        </Suspense>
      </div>
    </div>
  )
}
