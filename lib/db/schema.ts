import { sql } from "drizzle-orm"
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"

import type {
  AcType,
  Amenity,
  BrokerFeePayer,
  BuildingType,
  Disclosures,
  Doorman,
  Exposure,
  HeatControl,
  HeatType,
  Laundry,
  Layout,
  ListingSource,
  ListingStatus,
  OutdoorSpace,
  PetPolicy,
  Stove,
  TourChecklist,
  TriState,
  UtilitiesIncluded,
} from "@/lib/listing-fields"

export * from "./auth-schema"

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}

const emptyTextArray = sql`'{}'::text[]`

export type NearbyStation = {
  id: string
  name: string
  routes: string[]
  distanceM: number
  walkMin: number
}

/** Where each field's value came from. User edits are never overwritten by a re-import. */
export type FieldSources = Record<string, "import" | "user">

export const listings = pgTable(
  "listings",
  {
    id: uuid().primaryKey().defaultRandom(),
    status: text().$type<ListingStatus>().notNull().default("saved"),
    rating: integer(),
    favorite: boolean().notNull().default(false),

    source: text().$type<ListingSource>().notNull().default("other"),
    sourceUrl: text(),
    canonicalUrl: text().unique(),
    sourceListingId: text(),
    /** Created from a URL the server couldn't fetch; save it with the extension to fill in. */
    needsCapture: boolean().notNull().default(false),
    title: text(),

    address: text(),
    unit: text(),
    addrKey: text(),
    buildingName: text(),
    neighborhood: text(),
    borough: text(),
    zip: text(),
    lat: doublePrecision(),
    lng: doublePrecision(),
    bbl: text(),
    bin: text(),

    grossRent: integer(),
    netEffectiveRent: integer(),
    concession: text(),
    leaseMonths: integer(),
    brokerFee: integer(),
    brokerFeePayer: text().$type<BrokerFeePayer>(),
    appFee: integer(),
    deposit: integer(),
    amenityFee: integer(),
    petFee: integer(),
    petRent: integer(),
    guarantorOk: text().$type<TriState>(),
    incomeMultiple: integer(),
    rentStabilized: text().$type<TriState>(),
    estUtilities: integer(),

    beds: real(),
    baths: real(),
    sqft: integer(),
    floor: integer(),
    layout: text().$type<Layout>(),
    laundry: text().$type<Laundry>(),
    dishwasher: boolean(),
    stove: text().$type<Stove>(),
    ac: text().$type<AcType>(),
    heatType: text().$type<HeatType>(),
    heatControl: text().$type<HeatControl>(),
    outdoorSpace: text().$type<OutdoorSpace>(),
    exposure: text().array().$type<Exposure[]>().notNull().default(emptyTextArray),
    lightScore: integer(),
    furnished: boolean(),
    utilitiesIncluded: jsonb().$type<UtilitiesIncluded>().notNull().default({}),

    buildingType: text().$type<BuildingType>(),
    elevator: boolean(),
    doorman: text().$type<Doorman>(),
    liveInSuper: boolean(),
    pets: text().$type<PetPolicy>(),
    petWeightLimit: integer(),
    amenities: text().array().$type<Amenity[]>().notNull().default(emptyTextArray),
    management: text(),
    yearBuilt: integer(),

    availableDate: date(),
    contactedAt: timestamp({ withTimezone: true }),
    tourAt: timestamp({ withTimezone: true }),

    description: text(),
    highlights: text().array().notNull().default(emptyTextArray),
    pros: text().array().notNull().default(emptyTextArray),
    cons: text().array().notNull().default(emptyTextArray),
    notes: text(),
    tourChecklist: jsonb().$type<TourChecklist>().notNull().default({}),
    disclosures: jsonb().$type<Disclosures>().notNull().default({}),

    nearbyStations: jsonb().$type<NearbyStation[]>(),
    fieldSources: jsonb().$type<FieldSources>().notNull().default({}),
    raw: jsonb().$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (t) => [index().on(t.status), index().on(t.addrKey), index().on(t.bin)]
)

export const photos = pgTable(
  "photos",
  {
    id: uuid().primaryKey().defaultRandom(),
    listingId: uuid()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    sourceUrl: text().notNull(),
    /** Copy in Vercel Blob so the photo survives the listing being taken down. */
    blobUrl: text(),
    position: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.listingId, t.sourceUrl), index().on(t.listingId)]
)

export const contacts = pgTable("contacts", {
  id: uuid().primaryKey().defaultRandom(),
  name: text(),
  email: text().unique(),
  phone: text(),
  brokerage: text(),
  ...timestamps,
})

export const listingContacts = pgTable(
  "listing_contacts",
  {
    listingId: uuid()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    contactId: uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    role: text().notNull().default("agent"),
  },
  (t) => [primaryKey({ columns: [t.listingId, t.contactId] })]
)

export const places = pgTable("places", {
  id: uuid().primaryKey().defaultRandom(),
  label: text().notNull(),
  address: text().notNull(),
  lat: doublePrecision().notNull(),
  lng: doublePrecision().notNull(),
  /** Local (America/New_York) arrival time used for commute routing, "HH:MM". */
  arriveBy: text().notNull().default("09:00"),
  isPrimary: boolean().notNull().default(false),
  ...timestamps,
})

export type CommuteLine = {
  name: string
  color: string
  textColor: string
  vehicle: string
}

export type CommuteStep =
  | {
      kind: "walk"
      durationSec: number
      distanceM: number
      instruction?: string
      path: [number, number][]
    }
  | {
      kind: "transit"
      durationSec: number
      distanceM: number
      line: CommuteLine
      headsign?: string
      stopCount?: number
      departureStop: string
      arrivalStop: string
      departureTime?: string
      arrivalTime?: string
      path: [number, number][]
    }

export type CommuteRoute = {
  durationSec: number
  distanceM: number
  walkSec: number
  firstWalkSec: number
  firstWalkM: number
  firstStation: string | null
  transfers: number
  lines: CommuteLine[]
  fare: string | null
  steps: CommuteStep[]
}

export const commutes = pgTable(
  "commutes",
  {
    id: uuid().primaryKey().defaultRandom(),
    listingId: uuid()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    placeId: uuid()
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    mode: text().notNull().default("transit"),
    durationSec: integer(),
    walkSec: integer(),
    firstWalkSec: integer(),
    firstWalkM: integer(),
    firstStation: text(),
    transfers: integer(),
    lines: jsonb().$type<CommuteLine[]>(),
    fare: text(),
    route: jsonb().$type<CommuteRoute>(),
    alternatives: jsonb().$type<CommuteRoute[]>(),
    provider: text().notNull().default("google"),
    inputsHash: text(),
    error: text(),
    fetchedAt: timestamp({ withTimezone: true }),
  },
  (t) => [unique().on(t.listingId, t.placeId, t.mode)]
)

export type MatchStatus = "auto" | "suggested" | "confirmed" | "unmatched" | "ignored"

export type MatchCandidate = {
  listingId: string
  score: number
  reasons: string[]
}

export const emailThreads = pgTable(
  "email_threads",
  {
    /** Gmail thread id */
    id: text().primaryKey(),
    subject: text(),
    snippet: text(),
    lastMessageAt: timestamp({ withTimezone: true }),
    unread: boolean().notNull().default(false),
    listingId: uuid().references(() => listings.id, { onDelete: "set null" }),
    matchStatus: text().$type<MatchStatus>().notNull().default("unmatched"),
    matchMethod: text(),
    matchScore: integer(),
    candidates: jsonb().$type<MatchCandidate[]>().notNull().default([]),
    labeled: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [index().on(t.listingId), index().on(t.matchStatus)]
)

export type ExtractedEmailData = {
  urls: string[]
  addresses: string[]
}

export const emailMessages = pgTable(
  "email_messages",
  {
    /** Gmail message id */
    id: text().primaryKey(),
    threadId: text()
      .notNull()
      .references(() => emailThreads.id, { onDelete: "cascade" }),
    rfcMessageId: text(),
    inReplyTo: text(),
    references: text(),
    fromName: text(),
    fromEmail: text(),
    replyTo: text(),
    toEmails: text().array().notNull().default(emptyTextArray),
    ccEmails: text().array().notNull().default(emptyTextArray),
    subject: text(),
    sentAt: timestamp({ withTimezone: true }).notNull(),
    direction: text().$type<"in" | "out">().notNull(),
    snippet: text(),
    text: text(),
    html: text(),
    cleanText: text(),
    extracted: jsonb().$type<ExtractedEmailData>(),
    labelIds: text().array().notNull().default(emptyTextArray),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.threadId), index().on(t.fromEmail)]
)

export const gmailSyncState = pgTable("gmail_sync_state", {
  id: integer().primaryKey().default(1),
  emailAddress: text(),
  historyId: text(),
  lastSyncAt: timestamp({ withTimezone: true }),
  /** Message ids found but not processed yet; worked through a batch per sync call. */
  pending: jsonb().$type<string[]>().notNull().default([]),
  /** Listings whose address/agents have been searched for in past mail. */
  searchedListingIds: jsonb().$type<string[]>().notNull().default([]),
  labelId: text(),
  lastError: text(),
})

export type QuickReplyTemplate = { id: string; label: string; body: string }

export const appSettings = pgTable("app_settings", {
  id: integer().primaryKey().default(1),
  occupants: integer().notNull().default(1),
  huntStartDate: date(),
  gmailLabel: boolean().notNull().default(true),
  gmailArchive: boolean().notNull().default(false),
  templates: jsonb().$type<QuickReplyTemplate[]>(),
  ...timestamps,
})

export const buildingHealth = pgTable("building_health", {
  bbl: text().primaryKey(),
  bin: text(),
  hpdOpenA: integer(),
  hpdOpenB: integer(),
  hpdOpenC: integer(),
  heatComplaints12m: integer(),
  bedbugLatest: jsonb().$type<{
    filingDate: string
    infestedUnits: number
    eradicatedUnits: number
    reinfestedUnits: number
  } | null>(),
  fetchedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

export const apiTokens = pgTable("api_tokens", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  tokenHash: text().notNull().unique(),
  prefix: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp({ withTimezone: true }),
})

export type Listing = typeof listings.$inferSelect
export type NewListing = typeof listings.$inferInsert
export type Photo = typeof photos.$inferSelect
export type Contact = typeof contacts.$inferSelect
export type Place = typeof places.$inferSelect
export type Commute = typeof commutes.$inferSelect
export type EmailThread = typeof emailThreads.$inferSelect
export type EmailMessage = typeof emailMessages.$inferSelect
export type AppSettings = typeof appSettings.$inferSelect
export type BuildingHealth = typeof buildingHealth.$inferSelect
