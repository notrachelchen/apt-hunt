import type { Metadata } from "next"

import { NewListingForm } from "@/components/listings/new-listing-form"
import { PageHeader } from "@/components/page-header"

export const metadata: Metadata = { title: "New listing" }

export default function NewListingPage() {
  return (
    <>
      <PageHeader title="New listing" />
      <div className="mx-auto max-w-3xl p-4 md:p-6">
        <NewListingForm />
      </div>
    </>
  )
}
