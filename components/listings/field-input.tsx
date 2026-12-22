"use client"

import { StarIcon } from "lucide-react"
import { useState } from "react"

import { DatePicker } from "@/components/date-picker"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { FieldConfig } from "@/lib/listing-field-config"
import { cn } from "@/lib/utils"

type Props = {
  field: FieldConfig
  value: unknown
  onCommit: (value: unknown) => void
  imported?: boolean
}

/** One editable listing field. Text inputs commit on blur/Enter; everything else commits on change. */
export function FieldInput({ field, value, onCommit, imported }: Props) {
  const id = `field-${field.key}`
  return (
    <Field className={cn(field.wide && "sm:col-span-2")}>
      <FieldLabel htmlFor={id} className="flex items-center gap-1.5">
        {field.label}
        {imported && value != null && value !== "" ? (
          <span className="text-[10px] font-normal tracking-wide text-muted-foreground uppercase">imported</span>
        ) : null}
      </FieldLabel>
      <Control id={id} field={field} value={value} onCommit={onCommit} />
      {field.description ? <FieldDescription>{field.description}</FieldDescription> : null}
    </Field>
  )
}

function Control({ id, field, value, onCommit }: Props & { id: string }) {
  switch (field.type) {
    case "money":
    case "int":
    case "number":
      return <NumberControl id={id} field={field} value={value as number | null} onCommit={onCommit} />
    case "text":
    case "url":
      return <TextControl id={id} type={field.type} value={value as string | null} onCommit={onCommit} />
    case "textarea":
      return <TextControl id={id} multiline value={value as string | null} onCommit={onCommit} />
    case "date":
      return <DatePicker id={id} value={(value as string | null) ?? null} onChange={onCommit} />
    case "select": {
      const items = [{ value: null as string | null, label: "—" }, ...field.options]
      return (
        <Select items={items} value={(value as string | null) ?? null} onValueChange={(v) => onCommit(v ?? null)}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((o) => (
              <SelectItem key={o.value ?? "none"} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
    }
    case "bool":
      return (
        <ToggleGroup
          id={id}
          variant="outline"
          spacing={0}
          value={value == null ? [] : [value ? "yes" : "no"]}
          onValueChange={(v: string[]) => onCommit(v.length ? v[0] === "yes" : null)}
        >
          <ToggleGroupItem value="yes" className="px-4">
            Yes
          </ToggleGroupItem>
          <ToggleGroupItem value="no" className="px-4">
            No
          </ToggleGroupItem>
        </ToggleGroup>
      )
    case "multi":
      return (
        <ToggleGroup
          id={id}
          multiple
          variant="outline"
          size="sm"
          className="flex-wrap"
          value={(value as string[] | null) ?? []}
          onValueChange={(v: string[]) => onCommit(v)}
        >
          {field.options.map((o) => (
            <ToggleGroupItem key={o.value} value={o.value}>
              {o.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )
    case "checks": {
      const current = (value as Record<string, boolean> | null) ?? {}
      return (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {field.options.map((o) => (
            <Label key={o.value} className="flex items-center gap-2 font-normal">
              <Checkbox
                checked={Boolean(current[o.value])}
                onCheckedChange={(checked) => onCommit({ ...current, [o.value]: Boolean(checked) })}
              />
              {o.label}
            </Label>
          ))}
        </div>
      )
    }
    case "rating":
      return <Rating id={id} value={value as number | null} onChange={onCommit} />
  }
}

function NumberControl({
  id,
  field,
  value,
  onCommit,
}: {
  id: string
  field: Extract<FieldConfig, { type: "money" | "int" | "number" }>
  value: number | null
  onCommit: (v: unknown) => void
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value))
  const [prev, setPrev] = useState(value)
  if (value !== prev) {
    setPrev(value)
    setDraft(value == null ? "" : String(value))
  }

  const commit = () => {
    const cleaned = draft.replace(/[$,\s]/g, "")
    const next = cleaned === "" ? null : field.type === "number" ? Number(cleaned) : Math.round(Number(cleaned))
    if (next !== null && Number.isNaN(next)) return setDraft(value == null ? "" : String(value))
    if (next !== value) onCommit(next)
  }

  return (
    <InputGroup>
      {field.type === "money" ? (
        <InputGroupAddon>
          <InputGroupText>$</InputGroupText>
        </InputGroupAddon>
      ) : null}
      <InputGroupInput
        id={id}
        inputMode="decimal"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="tabular-nums"
      />
      {field.suffix ? (
        <InputGroupAddon align="inline-end">
          <InputGroupText>{field.suffix}</InputGroupText>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  )
}

export function TextControl({
  id,
  value,
  onCommit,
  multiline,
  type = "text",
  placeholder,
}: {
  id: string
  value: string | null
  onCommit: (v: string | null) => void
  multiline?: boolean
  type?: "text" | "url"
  placeholder?: string
}) {
  const [draft, setDraft] = useState(value ?? "")
  const [prev, setPrev] = useState(value)
  if (value !== prev) {
    setPrev(value)
    setDraft(value ?? "")
  }
  const commit = () => {
    const next = draft.trim() === "" ? null : draft.trim()
    if (next !== value) onCommit(next)
  }
  if (multiline) {
    return (
      <Textarea
        id={id}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        className="min-h-28"
      />
    )
  }
  return (
    <Input
      id={id}
      type={type}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  )
}

export function Rating({
  id,
  value,
  onChange,
  size = "md",
}: {
  id?: string
  value: number | null
  onChange: (v: number | null) => void
  size?: "sm" | "md"
}) {
  return (
    <div id={id} className="flex items-center gap-0.5" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          onClick={() => onChange(value === n ? null : n)}
          className="rounded-sm p-0.5 text-muted-foreground outline-none hover:text-amber-500 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <StarIcon
            className={cn(size === "sm" ? "size-4" : "size-5", value != null && n <= value && "fill-amber-400 text-amber-400")}
          />
        </button>
      ))}
    </div>
  )
}
