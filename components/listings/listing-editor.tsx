"use client"

import { useOptimistic, useTransition } from "react"

import { FieldInput } from "@/components/listings/field-input"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { FieldGroup } from "@/components/ui/field"
import { toast } from "@/components/ui/toast"
import { updateListing } from "@/lib/actions/listings"
import type { Listing } from "@/lib/db/schema"
import { FIELD_SECTIONS, type FieldSection } from "@/lib/listing-field-config"
import type { ListingPatch } from "@/lib/listing-schema"

/** Hook for auto-saving listing fields with optimistic updates. */
export function useListingPatch(listing: Listing) {
  const [optimistic, applyOptimistic] = useOptimistic(listing, (state, patch: ListingPatch) => ({
    ...state,
    ...(patch as Partial<Listing>),
  }))
  const [pending, startTransition] = useTransition()

  const save = (patch: ListingPatch) =>
    startTransition(async () => {
      applyOptimistic(patch)
      const result = await updateListing(listing.id, patch)
      if (!result.ok) toast.add({ title: "Couldn't save", description: result.error, type: "error" })
    })

  return { listing: optimistic, save, pending }
}

function filledCount(section: FieldSection, listing: Listing) {
  return section.fields.filter((f) => {
    const v = listing[f.key as keyof Listing]
    if (v == null || v === "") return false
    if (Array.isArray(v)) return v.length > 0
    if (typeof v === "object") return Object.values(v).some(Boolean)
    return true
  }).length
}

export function ListingEditor({
  listing: initial,
  sections = FIELD_SECTIONS,
  defaultOpen = ["costs", "unit"],
}: {
  listing: Listing
  sections?: FieldSection[]
  defaultOpen?: string[]
}) {
  const { listing, save } = useListingPatch(initial)

  return (
    <Accordion multiple defaultValue={defaultOpen} className="rounded-xl border">
      {sections.map((section) => (
        <AccordionItem key={section.id} value={section.id} className="px-4">
          <AccordionTrigger>
            <span className="flex items-center gap-2">
              {section.title}
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {filledCount(section, listing)}/{section.fields.length}
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent>
            <FieldGroup className="grid gap-x-4 gap-y-5 pb-2 sm:grid-cols-2">
              {section.fields.map((field) => (
                <FieldInput
                  key={field.key}
                  field={field}
                  value={listing[field.key as keyof Listing]}
                  imported={initial.fieldSources[field.key] === "import"}
                  onCommit={(value) => save({ [field.key]: value } as ListingPatch)}
                />
              ))}
            </FieldGroup>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
