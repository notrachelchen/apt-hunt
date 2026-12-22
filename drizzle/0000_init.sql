CREATE TABLE "api_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"prefix" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "api_tokens_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"occupants" integer DEFAULT 1 NOT NULL,
	"hunt_start_date" date,
	"gmail_label" boolean DEFAULT true NOT NULL,
	"gmail_archive" boolean DEFAULT false NOT NULL,
	"templates" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "building_health" (
	"bbl" text PRIMARY KEY NOT NULL,
	"bin" text,
	"hpd_open_a" integer,
	"hpd_open_b" integer,
	"hpd_open_c" integer,
	"heat_complaints12m" integer,
	"bedbug_latest" jsonb,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "commutes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"place_id" uuid NOT NULL,
	"mode" text DEFAULT 'transit' NOT NULL,
	"duration_sec" integer,
	"walk_sec" integer,
	"first_walk_sec" integer,
	"first_walk_m" integer,
	"first_station" text,
	"transfers" integer,
	"lines" jsonb,
	"fare" text,
	"route" jsonb,
	"alternatives" jsonb,
	"provider" text DEFAULT 'google' NOT NULL,
	"inputs_hash" text,
	"error" text,
	"fetched_at" timestamp with time zone,
	CONSTRAINT "commutes_listingId_placeId_mode_unique" UNIQUE("listing_id","place_id","mode")
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text,
	"email" text,
	"phone" text,
	"brokerage" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contacts_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "email_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"thread_id" text NOT NULL,
	"rfc_message_id" text,
	"in_reply_to" text,
	"references" text,
	"from_name" text,
	"from_email" text,
	"reply_to" text,
	"to_emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"cc_emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"subject" text,
	"sent_at" timestamp with time zone NOT NULL,
	"direction" text NOT NULL,
	"snippet" text,
	"text" text,
	"html" text,
	"clean_text" text,
	"extracted" jsonb,
	"label_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_threads" (
	"id" text PRIMARY KEY NOT NULL,
	"subject" text,
	"snippet" text,
	"last_message_at" timestamp with time zone,
	"unread" boolean DEFAULT false NOT NULL,
	"listing_id" uuid,
	"match_status" text DEFAULT 'unmatched' NOT NULL,
	"match_method" text,
	"match_score" integer,
	"candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"labeled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gmail_sync_state" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"email_address" text,
	"history_id" text,
	"last_sync_at" timestamp with time zone,
	"pending" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"searched_listing_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"label_id" text,
	"last_error" text
);
--> statement-breakpoint
CREATE TABLE "listing_contacts" (
	"listing_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"role" text DEFAULT 'agent' NOT NULL,
	CONSTRAINT "listing_contacts_listing_id_contact_id_pk" PRIMARY KEY("listing_id","contact_id")
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'saved' NOT NULL,
	"rating" integer,
	"favorite" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT 'other' NOT NULL,
	"source_url" text,
	"canonical_url" text,
	"source_listing_id" text,
	"needs_capture" boolean DEFAULT false NOT NULL,
	"title" text,
	"address" text,
	"unit" text,
	"addr_key" text,
	"building_name" text,
	"neighborhood" text,
	"borough" text,
	"zip" text,
	"lat" double precision,
	"lng" double precision,
	"bbl" text,
	"bin" text,
	"gross_rent" integer,
	"net_effective_rent" integer,
	"concession" text,
	"lease_months" integer,
	"broker_fee" integer,
	"broker_fee_payer" text,
	"app_fee" integer,
	"deposit" integer,
	"amenity_fee" integer,
	"pet_fee" integer,
	"pet_rent" integer,
	"guarantor_ok" text,
	"income_multiple" integer,
	"rent_stabilized" text,
	"est_utilities" integer,
	"beds" real,
	"baths" real,
	"sqft" integer,
	"floor" integer,
	"layout" text,
	"laundry" text,
	"dishwasher" boolean,
	"stove" text,
	"ac" text,
	"heat_type" text,
	"heat_control" text,
	"outdoor_space" text,
	"exposure" text[] DEFAULT '{}'::text[] NOT NULL,
	"light_score" integer,
	"furnished" boolean,
	"utilities_included" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"building_type" text,
	"elevator" boolean,
	"doorman" text,
	"live_in_super" boolean,
	"pets" text,
	"pet_weight_limit" integer,
	"amenities" text[] DEFAULT '{}'::text[] NOT NULL,
	"management" text,
	"year_built" integer,
	"available_date" date,
	"contacted_at" timestamp with time zone,
	"tour_at" timestamp with time zone,
	"description" text,
	"highlights" text[] DEFAULT '{}'::text[] NOT NULL,
	"pros" text[] DEFAULT '{}'::text[] NOT NULL,
	"cons" text[] DEFAULT '{}'::text[] NOT NULL,
	"notes" text,
	"tour_checklist" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"disclosures" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"nearby_stations" jsonb,
	"field_sources" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listings_canonicalUrl_unique" UNIQUE("canonical_url")
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"source_url" text NOT NULL,
	"blob_url" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photos_listingId_sourceUrl_unique" UNIQUE("listing_id","source_url")
);
--> statement-breakpoint
CREATE TABLE "places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"address" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"arrive_by" text DEFAULT '09:00' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "commutes" ADD CONSTRAINT "commutes_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commutes" ADD CONSTRAINT "commutes_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_thread_id_email_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."email_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_threads" ADD CONSTRAINT "email_threads_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_contacts" ADD CONSTRAINT "listing_contacts_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_contacts" ADD CONSTRAINT "listing_contacts_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_messages_thread_id_index" ON "email_messages" USING btree ("thread_id");--> statement-breakpoint
CREATE INDEX "email_messages_from_email_index" ON "email_messages" USING btree ("from_email");--> statement-breakpoint
CREATE INDEX "email_threads_listing_id_index" ON "email_threads" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "email_threads_match_status_index" ON "email_threads" USING btree ("match_status");--> statement-breakpoint
CREATE INDEX "listings_status_index" ON "listings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "listings_addr_key_index" ON "listings" USING btree ("addr_key");--> statement-breakpoint
CREATE INDEX "listings_bin_index" ON "listings" USING btree ("bin");--> statement-breakpoint
CREATE INDEX "photos_listing_id_index" ON "photos" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");