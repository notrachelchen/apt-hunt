"use client"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"

export type ListingOption = { id: string; label: string; detail?: string | null }

/** Searchable listing picker used to link an email thread to a listing. */
export function ListingPicker({
  options,
  onSelect,
  placeholder = "Search your listings…",
  disabled,
}: {
  options: ListingOption[]
  onSelect: (id: string) => void
  placeholder?: string
  disabled?: boolean
}) {
  return (
    <Combobox
      items={options}
      itemToStringLabel={(o: ListingOption) => o.label}
      itemToStringValue={(o: ListingOption) => o.id}
      onValueChange={(o: ListingOption | null) => o && onSelect(o.id)}
      disabled={disabled}
    >
      <ComboboxInput placeholder={placeholder} className="w-full" />
      <ComboboxContent>
        <ComboboxEmpty>No listings found.</ComboboxEmpty>
        <ComboboxList>
          {(o: ListingOption) => (
            <ComboboxItem key={o.id} value={o}>
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{o.label}</span>
                {o.detail ? <span className="truncate text-xs text-muted-foreground">{o.detail}</span> : null}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
