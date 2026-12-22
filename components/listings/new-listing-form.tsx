"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { FieldInput } from "@/components/listings/field-input"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { createListing } from "@/lib/actions/listings"
import { FIELD_SECTIONS } from "@/lib/listing-field-config"
import type { ListingPatch } from "@/lib/listing-schema"

// The essentials; everything else can be filled in on the listing page.
const QUICK_KEYS = ["address", "unit", "neighborhood", "borough", "sourceUrl", "grossRent", "netEffectiveRent", "brokerFeePayer", "beds", "baths", "sqft", "availableDate", "laundry", "pets"]
const QUICK_FIELDS = FIELD_SECTIONS.flatMap((s) => s.fields).filter((f) => QUICK_KEYS.includes(f.key))

export function NewListingForm() {
  const router = useRouter()
  const [values, setValues] = useState<ListingPatch>({})
  const [pending, startTransition] = useTransition()

  return (
    <Card>
      <CardHeader>
        <CardTitle>Enter a listing by hand</CardTitle>
        <CardDescription>For listings from a text, a sign on the street, or a friend. Add more details after saving.</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          {QUICK_FIELDS.map((field) => (
            <FieldInput
              key={field.key}
              field={field}
              value={values[field.key] ?? null}
              onCommit={(v) => setValues((prev) => ({ ...prev, [field.key]: v }))}
            />
          ))}
        </FieldGroup>
      </CardContent>
      <CardFooter className="justify-end">
        <Button
          disabled={pending || (!values.address && !values.sourceUrl)}
          onClick={() =>
            startTransition(async () => {
              const result = await createListing(values)
              if (!result.ok) return void toast.add({ title: "Couldn't save", description: result.error, type: "error" })
              router.push(`/listings/${result.data.id}`)
            })
          }
        >
          {pending ? <Spinner /> : null}
          Save listing
        </Button>
      </CardFooter>
    </Card>
  )
}
