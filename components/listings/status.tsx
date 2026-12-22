"use client"

import { useTransition } from "react"

import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/components/ui/toast"
import { updateListing } from "@/lib/actions/listings"
import { LISTING_STATUSES, STATUS_COLORS, STATUS_LABELS, type ListingStatus } from "@/lib/listing-fields"
import { cn } from "@/lib/utils"

function Dot({ status }: { status: ListingStatus }) {
  return <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLORS[status] }} />
}

export function StatusBadge({ status, className }: { status: ListingStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 bg-background/90 backdrop-blur", className)}>
      <Dot status={status} />
      {STATUS_LABELS[status]}
    </Badge>
  )
}

const items = LISTING_STATUSES.map((s) => ({ value: s.value, label: s.label }))

export function StatusSelect({
  listingId,
  status,
  size = "default",
  className,
}: {
  listingId: string
  status: ListingStatus
  size?: "sm" | "default"
  className?: string
}) {
  const [pending, startTransition] = useTransition()
  return (
    <Select
      items={items}
      value={status}
      onValueChange={(value) => {
        if (!value || value === status) return
        startTransition(async () => {
          const result = await updateListing(listingId, { status: value as ListingStatus })
          if (!result.ok) toast.add({ title: "Couldn't update status", description: result.error, type: "error" })
        })
      }}
    >
      <SelectTrigger size={size} className={cn("min-w-36", pending && "opacity-60", className)}>
        <SelectValue>
          {(value: ListingStatus) => (
            <span className="flex items-center gap-2">
              <Dot status={value} />
              {STATUS_LABELS[value]}
            </span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <Dot status={item.value} />
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
