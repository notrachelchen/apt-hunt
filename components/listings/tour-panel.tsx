"use client"

import { format, parseISO } from "date-fns"
import { PlusIcon, XIcon } from "lucide-react"
import { useState } from "react"

import { DatePicker } from "@/components/date-picker"
import { TextControl } from "@/components/listings/field-input"
import { useListingPatch } from "@/components/listings/listing-editor"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Listing } from "@/lib/db/schema"
import { TOUR_CHECKS } from "@/lib/listing-fields"

export function TourPanel({ listing: initial }: { listing: Listing }) {
  const { listing, save } = useListingPatch(initial)
  const tourAt = listing.tourAt ? new Date(listing.tourAt) : null
  const tourDate = tourAt ? format(tourAt, "yyyy-MM-dd") : null
  const tourTime = tourAt ? format(tourAt, "HH:mm") : ""

  const setTour = (date: string | null, time: string) => {
    if (!date) return save({ tourAt: null })
    save({ tourAt: parseISO(`${date}T${time || "12:00"}`).toISOString() })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Viewing</CardTitle>
          <CardDescription>When you&apos;re seeing it, and what to check while you&apos;re there.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <Field>
              <FieldLabel htmlFor="tour-date">Date</FieldLabel>
              <DatePicker id="tour-date" value={tourDate} onChange={(d) => setTour(d, tourTime)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="tour-time">Time</FieldLabel>
              <Input
                id="tour-time"
                type="time"
                defaultValue={tourTime}
                key={tourTime}
                disabled={!tourDate}
                onBlur={(e) => e.target.value !== tourTime && setTour(tourDate, e.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-2.5">
            <div className="text-sm font-medium">Checklist</div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {TOUR_CHECKS.map((check) => (
                <Label key={check.value} className="flex items-center gap-2 font-normal">
                  <Checkbox
                    checked={Boolean(listing.tourChecklist[check.value])}
                    onCheckedChange={(checked) =>
                      save({ tourChecklist: { ...listing.tourChecklist, [check.value]: Boolean(checked) } })
                    }
                  />
                  {check.label}
                </Label>
              ))}
            </div>
          </div>
          <div className="grid gap-2.5">
            <div className="text-sm font-medium">Required disclosures received</div>
            <Label className="flex items-center gap-2 font-normal">
              <Checkbox
                checked={Boolean(listing.disclosures.bedbugHistory)}
                onCheckedChange={(c) => save({ disclosures: { ...listing.disclosures, bedbugHistory: Boolean(c) } })}
              />
              Bedbug history (one year, NYC)
            </Label>
            <Label className="flex items-center gap-2 font-normal">
              <Checkbox
                checked={Boolean(listing.disclosures.floodHistory)}
                onCheckedChange={(c) => save({ disclosures: { ...listing.disclosures, floodHistory: Boolean(c) } })}
              />
              Flood history and risk (NY RPL §231-b)
            </Label>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Notes</CardTitle>
          <CardDescription>Pros, cons and anything you&apos;ll want to remember.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <ListEditor label="Pros" items={listing.pros} onChange={(pros) => save({ pros })} />
            <ListEditor label="Cons" items={listing.cons} onChange={(cons) => save({ cons })} />
          </div>
          <Field>
            <FieldLabel htmlFor="notes">Notes</FieldLabel>
            <TextControl
              id="notes"
              multiline
              placeholder="Super was friendly, water pressure great, street is loud at night…"
              value={listing.notes}
              onCommit={(notes) => save({ notes })}
            />
          </Field>
        </CardContent>
      </Card>
    </div>
  )
}

function ListEditor({ label, items, onChange }: { label: string; items: string[]; onChange: (items: string[]) => void }) {
  const [draft, setDraft] = useState("")
  const add = () => {
    const value = draft.trim()
    if (!value) return
    onChange([...items, value])
    setDraft("")
  }
  return (
    <div className="grid gap-2">
      <div className="text-sm font-medium">{label}</div>
      <ul className="grid gap-1">
        {items.map((item, i) => (
          <li key={`${item}-${i}`} className="group/item flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1 text-sm">
            <span className="flex-1">{item}</span>
            <button
              type="button"
              aria-label={`Remove ${item}`}
              className="text-muted-foreground opacity-0 group-hover/item:opacity-100 hover:text-foreground"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              <XIcon className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-1.5">
        <Input
          value={draft}
          placeholder={`Add ${label.toLowerCase().slice(0, -1)}`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              add()
            }
          }}
        />
        <Button variant="outline" size="icon" aria-label={`Add ${label}`} onClick={add}>
          <PlusIcon />
        </Button>
      </div>
    </div>
  )
}
