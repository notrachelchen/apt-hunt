import type { Metadata } from "next"
import { Suspense } from "react"

import { CompareTable } from "@/components/compare/compare-table"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { getListingSummaries, getSettings } from "@/lib/data/listings"

export const metadata: Metadata = { title: "Compare" }

async function Compare() {
  const [listings, settings] = await Promise.all([getListingSummaries(), getSettings()])
  return <CompareTable listings={listings} occupants={settings.occupants} />
}

export default function ComparePage() {
  return (
    <>
      <PageHeader title="Compare" />
      <div className="p-4 md:p-6">
        <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
          <Compare />
        </Suspense>
      </div>
    </>
  )
}
