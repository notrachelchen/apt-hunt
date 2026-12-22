import { z } from "zod"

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
  LISTING_STATUSES,
  OUTDOOR_SPACES,
  PET_POLICIES,
  STOVES,
  TOUR_CHECKS,
  TRI_STATE,
  UTILITIES,
} from "@/lib/listing-fields"

type OptionList = readonly { value: string }[]

const values = <T extends OptionList>(options: T) =>
  options.map((o) => o.value) as unknown as [T[number]["value"], ...T[number]["value"][]]

const option = <T extends OptionList>(options: T) => z.enum(values(options)).nullable()
const money = z.number().int().min(0).max(1_000_000).nullable()
const smallInt = z.number().int().min(0).max(10_000).nullable()
const text = z.string().trim().max(5000).nullable()
const shortText = z.string().trim().max(300).nullable()
const isoDate = z.iso.date().nullable()
const isoDateTime = z.iso.datetime({ offset: true }).nullable()

/** Every field the user can edit. A patch is any subset of these. */
export const listingPatchSchema = z
  .object({
    status: z.enum(values(LISTING_STATUSES)),
    rating: z.number().int().min(1).max(5).nullable(),
    favorite: z.boolean(),

    title: shortText,
    sourceUrl: z.url().nullable(),
    address: shortText,
    unit: z.string().trim().max(20).nullable(),
    buildingName: shortText,
    neighborhood: shortText,
    borough: z.enum(BOROUGHS).nullable(),
    zip: z.string().trim().max(10).nullable(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),

    grossRent: money,
    netEffectiveRent: money,
    concession: shortText,
    leaseMonths: z.number().int().min(1).max(60).nullable(),
    brokerFee: money,
    brokerFeePayer: option(BROKER_FEE_PAYERS),
    appFee: money,
    deposit: money,
    amenityFee: money,
    petFee: money,
    petRent: money,
    guarantorOk: option(TRI_STATE),
    incomeMultiple: z.number().int().min(1).max(200).nullable(),
    rentStabilized: option(TRI_STATE),
    estUtilities: money,

    beds: z.number().min(0).max(20).nullable(),
    baths: z.number().min(0).max(20).nullable(),
    sqft: smallInt,
    floor: z.number().int().min(-2).max(150).nullable(),
    layout: option(LAYOUTS),
    laundry: option(LAUNDRY),
    dishwasher: z.boolean().nullable(),
    stove: option(STOVES),
    ac: option(AC_TYPES),
    heatType: option(HEAT_TYPES),
    heatControl: option(HEAT_CONTROL),
    outdoorSpace: option(OUTDOOR_SPACES),
    exposure: z.array(z.enum(values(EXPOSURES))),
    lightScore: z.number().int().min(1).max(5).nullable(),
    furnished: z.boolean().nullable(),
    utilitiesIncluded: z.partialRecord(z.enum(values(UTILITIES)), z.boolean()),

    buildingType: option(BUILDING_TYPES),
    elevator: z.boolean().nullable(),
    doorman: option(DOORMAN),
    liveInSuper: z.boolean().nullable(),
    pets: option(PET_POLICIES),
    petWeightLimit: smallInt,
    amenities: z.array(z.enum(values(AMENITIES))),
    management: shortText,
    yearBuilt: z.number().int().min(1700).max(2100).nullable(),

    availableDate: isoDate,
    contactedAt: isoDateTime,
    tourAt: isoDateTime,

    description: text,
    highlights: z.array(z.string().trim().max(200)).max(30),
    pros: z.array(z.string().trim().max(200)).max(30),
    cons: z.array(z.string().trim().max(200)).max(30),
    notes: z.string().max(20_000).nullable(),
    tourChecklist: z.partialRecord(z.enum(values(TOUR_CHECKS)), z.boolean()),
    disclosures: z.object({ bedbugHistory: z.boolean().optional(), floodHistory: z.boolean().optional() }),
  })
  .partial()

export type ListingPatch = z.infer<typeof listingPatchSchema>
