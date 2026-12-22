"use client"

import { format, parseISO } from "date-fns"
import { CalendarIcon, XIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/** Date picker bound to an ISO date string ("2027-02-01") or null. */
export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "Pick a date",
  className,
}: {
  id?: string
  value: string | null
  onChange: (value: string | null) => void
  placeholder?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const date = value ? parseISO(value) : undefined

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              variant="outline"
              className={cn("flex-1 justify-start font-normal", !date && "text-muted-foreground")}
            />
          }
        >
          <CalendarIcon />
          {date ? format(date, "EEE, MMM d, yyyy") : placeholder}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={date}
            onSelect={(d) => {
              onChange(d ? format(d, "yyyy-MM-dd") : null)
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {date ? (
        <Button variant="ghost" size="icon" aria-label="Clear date" onClick={() => onChange(null)}>
          <XIcon />
        </Button>
      ) : null}
    </div>
  )
}
