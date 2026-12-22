"use client"

import { BriefcaseIcon, MapPinIcon, PlusIcon, StarIcon, Trash2Icon } from "lucide-react"
import { useEffect, useRef, useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { addPlace, deletePlace, searchAddresses, updatePlace } from "@/lib/actions/settings"
import type { GeocodeResult } from "@/lib/address/geosearch"
import type { Place } from "@/lib/db/schema"

export function PlacesSettings({ places }: { places: Place[] }) {
  const [pending, startTransition] = useTransition()
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      const result = await fn()
      if (!result.ok) toast.add({ title: "Couldn't save", description: result.error, type: "error" })
    })

  return (
    <div className="grid gap-3">
      {places.length ? (
        <ItemGroup className="gap-2">
          {places.map((place) => (
            <Item key={place.id} variant="outline">
              <ItemMedia variant="icon">{place.isPrimary ? <BriefcaseIcon /> : <MapPinIcon />}</ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {place.label}
                  {place.isPrimary ? <span className="text-xs font-normal text-muted-foreground">Primary</span> : null}
                </ItemTitle>
                <ItemDescription>{place.address}</ItemDescription>
              </ItemContent>
              <ItemActions className="flex-wrap">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  Arrive by
                  <Input
                    type="time"
                    defaultValue={place.arriveBy}
                    className="h-8 w-32"
                    onBlur={(e) => e.target.value && e.target.value !== place.arriveBy && run(() => updatePlace(place.id, { arriveBy: e.target.value }))}
                  />
                </label>
                {!place.isPrimary ? (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Make primary"
                    disabled={pending}
                    onClick={() => run(() => updatePlace(place.id, { isPrimary: true }))}
                  >
                    <StarIcon />
                  </Button>
                ) : null}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${place.label}`}
                  disabled={pending}
                  onClick={() => run(() => deletePlace(place.id))}
                >
                  <Trash2Icon />
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      ) : (
        <p className="text-sm text-muted-foreground">
          Add your office to see subway directions and commute times for every apartment.
        </p>
      )}
      <AddPlaceDialog first={places.length === 0} />
    </div>
  )
}

function AddPlaceDialog({ first }: { first: boolean }) {
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState(first ? "Office" : "")
  const [arriveBy, setArriveBy] = useState("09:00")
  const [isPrimary, setIsPrimary] = useState(first)
  const [selected, setSelected] = useState<GeocodeResult | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="w-fit" />}>
        <PlusIcon />
        {first ? "Add your office" : "Add a place"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a place</DialogTitle>
          <DialogDescription>Commutes are routed on public transit to arrive by this time on a weekday.</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel htmlFor="place-label">Name</FieldLabel>
            <Input id="place-label" value={label} placeholder="Office" onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel>Address</FieldLabel>
            <AddressSearch onSelect={setSelected} />
            {selected ? <FieldDescription>{selected.label}</FieldDescription> : null}
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel htmlFor="place-arrive">Arrive by</FieldLabel>
              <Input id="place-arrive" type="time" value={arriveBy} onChange={(e) => setArriveBy(e.target.value)} />
            </Field>
            <Field orientation="horizontal" className="items-end">
              <Switch id="place-primary" checked={isPrimary} onCheckedChange={setIsPrimary} />
              <FieldLabel htmlFor="place-primary">Primary</FieldLabel>
            </Field>
          </div>
        </FieldGroup>
        <DialogFooter>
          <Button
            disabled={pending || !selected || !label.trim()}
            onClick={() =>
              startTransition(async () => {
                if (!selected) return
                const result = await addPlace({
                  label,
                  address: selected.label,
                  lat: selected.lat,
                  lng: selected.lng,
                  arriveBy,
                  isPrimary,
                })
                if (!result.ok) return void toast.add({ title: "Couldn't add place", description: result.error, type: "error" })
                toast.add({ title: `${label} added`, description: "Commutes are being computed for your listings.", type: "success" })
                setOpen(false)
                setSelected(null)
                setLabel("")
              })
            }
          >
            Add place
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Address autocomplete backed by NYC GeoSearch (Google geocoding outside the five boroughs). */
export function AddressSearch({ onSelect }: { onSelect: (result: GeocodeResult | null) => void }) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<GeocodeResult[]>([])
  const [loading, setLoading] = useState(false)
  const latest = useRef(0)

  useEffect(() => {
    if (query.trim().length < 3) return
    const id = ++latest.current
    const timer = setTimeout(async () => {
      setLoading(true)
      const found = await searchAddresses(query)
      if (id === latest.current) {
        setResults(found)
        setLoading(false)
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  return (
    <Combobox
      items={results}
      filter={null}
      itemToStringLabel={(r: GeocodeResult) => r.label}
      itemToStringValue={(r: GeocodeResult) => `${r.lat},${r.lng}`}
      onInputValueChange={setQuery}
      onValueChange={(r: GeocodeResult | null) => onSelect(r)}
    >
      <ComboboxInput placeholder="350 5th Ave, Manhattan" className="w-full" />
      <ComboboxContent>
        <ComboboxEmpty>{loading ? "Searching…" : query.length < 3 ? "Type an address" : "No matches"}</ComboboxEmpty>
        <ComboboxList>
          {(r: GeocodeResult) => (
            <ComboboxItem key={`${r.lat},${r.lng},${r.label}`} value={r}>
              <span className="flex flex-col">
                <span>{r.label}</span>
                {r.neighborhood || r.borough ? (
                  <span className="text-xs text-muted-foreground">{[r.neighborhood, r.borough].filter(Boolean).join(", ")}</span>
                ) : null}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
