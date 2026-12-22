import { desc } from "drizzle-orm"
import type { Metadata } from "next"
import { Suspense } from "react"

import { PageHeader } from "@/components/page-header"
import { GmailSettings } from "@/components/settings/gmail-settings"
import { ExtensionSettings, HouseholdSettings, TemplateSettings } from "@/components/settings/other-settings"
import { PlacesSettings } from "@/components/settings/places-settings"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { commuteConfigured } from "@/lib/commute"
import { db } from "@/lib/db"
import { apiTokens } from "@/lib/db/schema"
import { getGmailStatus } from "@/lib/data/email"
import { getPlaces, getSettings } from "@/lib/data/listings"
import { isDevBypass, requireUser } from "@/lib/session"

export const metadata: Metadata = { title: "Settings" }

function appUrl() {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  return "http://localhost:3000"
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-20">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

async function SettingsContent() {
  await requireUser()
  const [places, settings, gmail, tokens] = await Promise.all([
    getPlaces(),
    getSettings(),
    getGmailStatus(),
    db
      .select({ id: apiTokens.id, name: apiTokens.name, prefix: apiTokens.prefix, createdAt: apiTokens.createdAt, lastUsedAt: apiTokens.lastUsedAt })
      .from(apiTokens)
      .orderBy(desc(apiTokens.createdAt)),
  ])
  return (
    <div className="mx-auto grid max-w-3xl gap-6 p-4 md:p-6">
      <Section
        id="places"
        title="Office & places"
        description={
          commuteConfigured()
            ? "Commute times and subway directions are computed to each place."
            : "Add GOOGLE_MAPS_API_KEY to compute transit directions. Nearby stations work without it."
        }
      >
        <PlacesSettings places={places} />
      </Section>
      <Section id="gmail" title="Gmail" description="Agent emails are filed under each apartment, and you can reply from AptHunt.">
        <GmailSettings status={gmail} settings={settings} devBypass={isDevBypass()} />
      </Section>
      <Section id="extension" title="Chrome extension" description="Save listings from StreetEasy or any other site in one click.">
        <ExtensionSettings tokens={tokens} appUrl={appUrl()} />
      </Section>
      <Section id="household" title="Household" description="Who's splitting the rent.">
        <HouseholdSettings occupants={settings.occupants} />
      </Section>
      <Section id="templates" title="Quick replies" description="One-click starting points for agent replies.">
        <TemplateSettings templates={settings.templates} />
      </Section>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <Suspense
        fallback={
          <div className="mx-auto grid max-w-3xl gap-6 p-4 md:p-6">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-48 rounded-xl" />
            ))}
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
    </>
  )
}
