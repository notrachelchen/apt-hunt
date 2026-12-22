import {
  AC_TYPES,
  AMENITIES,
  BOROUGHS,
  BROKER_FEE_PAYERS,
  BUILDING_TYPES,
  DOORMAN,
  EXPOSURES,
  HEAT_CONTROL,
  HEAT_TYPES,
  LAUNDRY,
  LAYOUTS,
  OUTDOOR_SPACES,
  PET_POLICIES,
  STOVES,
  TRI_STATE,
  UTILITIES,
} from "@/lib/listing-fields"
import type { ListingPatch } from "@/lib/listing-schema"

type Option = { value: string; label: string }

export type FieldConfig = {
  key: keyof ListingPatch
  label: string
  description?: string
  /** Wider fields span both columns in the editor grid. */
  wide?: boolean
} & (
  | { type: "money" | "int" | "number"; suffix?: string; step?: number }
  | { type: "text" | "textarea" | "date" | "url" }
  | { type: "select"; options: readonly Option[] }
  | { type: "bool" }
  | { type: "multi"; options: readonly Option[] }
  | { type: "checks"; options: readonly Option[] }
  | { type: "rating" }
)

export type FieldSection = { id: string; title: string; fields: FieldConfig[] }

const boroughOptions = BOROUGHS.map((b) => ({ value: b, label: b }))

export const FIELD_SECTIONS: FieldSection[] = [
  {
    id: "costs",
    title: "Rent & fees",
    fields: [
      { key: "grossRent", label: "Gross rent", type: "money", suffix: "/mo" },
      {
        key: "netEffectiveRent",
        label: "Net effective rent",
        type: "money",
        suffix: "/mo",
        description: "Average monthly rent after free months.",
      },
      { key: "concession", label: "Concession", type: "text", description: "e.g. 1 month free on a 13-month lease" },
      { key: "leaseMonths", label: "Lease length", type: "int", suffix: "months" },
      {
        key: "brokerFeePayer",
        label: "Broker fee",
        type: "select",
        options: BROKER_FEE_PAYERS,
        description: "FARE Act: if the landlord's broker listed it, the landlord pays.",
      },
      { key: "brokerFee", label: "Broker fee amount", type: "money" },
      { key: "deposit", label: "Security deposit", type: "money", description: "Capped at one month's rent." },
      { key: "appFee", label: "Application fee", type: "money", description: "Capped at $20 in NY." },
      { key: "amenityFee", label: "Amenity fee", type: "money", suffix: "/mo" },
      { key: "estUtilities", label: "Est. utilities", type: "money", suffix: "/mo" },
      { key: "rentStabilized", label: "Rent stabilized", type: "select", options: TRI_STATE },
      { key: "guarantorOk", label: "Guarantors accepted", type: "select", options: TRI_STATE },
      {
        key: "incomeMultiple",
        label: "Income requirement",
        type: "int",
        suffix: "× rent",
        description: "Usually 40× monthly rent (80× for a guarantor).",
      },
    ],
  },
  {
    id: "unit",
    title: "Apartment",
    fields: [
      { key: "beds", label: "Bedrooms", type: "number", step: 0.5, description: "0 for a studio." },
      { key: "baths", label: "Bathrooms", type: "number", step: 0.5 },
      { key: "sqft", label: "Size", type: "int", suffix: "sq ft" },
      { key: "floor", label: "Floor", type: "int" },
      { key: "layout", label: "Layout", type: "select", options: LAYOUTS },
      { key: "outdoorSpace", label: "Outdoor space", type: "select", options: OUTDOOR_SPACES },
      { key: "exposure", label: "Exposure", type: "multi", options: EXPOSURES },
      { key: "lightScore", label: "Natural light", type: "rating" },
      { key: "furnished", label: "Furnished", type: "bool" },
      { key: "availableDate", label: "Available", type: "date" },
    ],
  },
  {
    id: "kitchen",
    title: "Kitchen, laundry & climate",
    fields: [
      { key: "laundry", label: "Laundry", type: "select", options: LAUNDRY },
      { key: "dishwasher", label: "Dishwasher", type: "bool" },
      { key: "stove", label: "Stove", type: "select", options: STOVES },
      { key: "ac", label: "Air conditioning", type: "select", options: AC_TYPES },
      { key: "heatType", label: "Heating", type: "select", options: HEAT_TYPES },
      { key: "heatControl", label: "Heat control", type: "select", options: HEAT_CONTROL },
      { key: "utilitiesIncluded", label: "Utilities included", type: "checks", options: UTILITIES, wide: true },
    ],
  },
  {
    id: "building",
    title: "Building",
    fields: [
      { key: "buildingType", label: "Building type", type: "select", options: BUILDING_TYPES },
      { key: "elevator", label: "Elevator", type: "bool" },
      { key: "doorman", label: "Doorman", type: "select", options: DOORMAN },
      { key: "liveInSuper", label: "Live-in super", type: "bool" },
      { key: "management", label: "Landlord / management", type: "text" },
      { key: "yearBuilt", label: "Year built", type: "int" },
      { key: "amenities", label: "Amenities", type: "multi", options: AMENITIES, wide: true },
    ],
  },
  {
    id: "pets",
    title: "Pets",
    fields: [
      { key: "pets", label: "Pet policy", type: "select", options: PET_POLICIES },
      { key: "petWeightLimit", label: "Weight limit", type: "int", suffix: "lb" },
      { key: "petFee", label: "Pet deposit / fee", type: "money" },
      { key: "petRent", label: "Pet rent", type: "money", suffix: "/mo" },
    ],
  },
  {
    id: "location",
    title: "Address",
    fields: [
      { key: "address", label: "Street address", type: "text" },
      { key: "unit", label: "Unit", type: "text" },
      { key: "buildingName", label: "Building name", type: "text" },
      { key: "neighborhood", label: "Neighborhood", type: "text" },
      { key: "borough", label: "Borough", type: "select", options: boroughOptions },
      { key: "zip", label: "ZIP", type: "text" },
      { key: "sourceUrl", label: "Listing link", type: "url", wide: true },
    ],
  },
]

export const ALL_FIELDS = FIELD_SECTIONS.flatMap((s) => s.fields)

export function optionLabel(field: FieldConfig, value: unknown): string | null {
  if (value == null || value === "") return null
  if (field.type === "select") return field.options.find((o) => o.value === value)?.label ?? String(value)
  if (field.type === "multi" && Array.isArray(value)) {
    if (!value.length) return null
    return value.map((v) => field.options.find((o) => o.value === v)?.label ?? v).join(", ")
  }
  if (field.type === "checks" && typeof value === "object") {
    const on = field.options.filter((o) => (value as Record<string, boolean>)[o.value])
    return on.length ? on.map((o) => o.label).join(", ") : null
  }
  if (field.type === "bool") return value ? "Yes" : "No"
  if (field.type === "money") return `$${Number(value).toLocaleString("en-US")}${"suffix" in field && field.suffix ? field.suffix : ""}`
  if ("suffix" in field && field.suffix) return `${value} ${field.suffix}`
  return String(value)
}
