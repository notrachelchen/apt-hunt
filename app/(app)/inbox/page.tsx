import { MailIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { InboxView } from "@/components/email/inbox-view"
import { SyncButton } from "@/components/email/sync-button"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { getGmailStatus, getInbox, getThread } from "@/lib/data/email"
import { getListingOptions, getSettings, listingLabel } from "@/lib/data/listings"

export const metadata: Metadata = { title: "Inbox" }

async function Inbox({ threadId }: { threadId: string | null }) {
  const status = await getGmailStatus()
  if (!status.connected) {
    return (
      <Empty className="mt-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MailIcon />
          </EmptyMedia>
          <EmptyTitle>Connect Gmail</EmptyTitle>
          <EmptyDescription>
            AptHunt pulls in agent emails, files each one under its apartment, and lets you reply from here. Only
            apartment-related emails are kept.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button nativeButton={false} render={<Link href="/settings#gmail" />}>Connect Gmail</Button>
        </EmptyContent>
      </Empty>
    )
  }
  const [inbox, selected, options, settings] = await Promise.all([
    getInbox(),
    threadId ? getThread(threadId) : null,
    getListingOptions(),
    getSettings(),
  ])
  return (
    <InboxView
      threads={inbox.threads}
      listings={inbox.listings}
      selected={selected}
      templates={settings.templates ?? undefined}
      allListings={options.map((o) => ({ id: o.id, label: listingLabel(o) }))}
    />
  )
}

async function HeaderSync() {
  const status = await getGmailStatus()
  return status.connected ? <SyncButton lastSyncAt={status.lastSyncAt} /> : null
}

export default function InboxPage({ searchParams }: PageProps<"/inbox">) {
  return (
    <div className="flex h-svh flex-col">
      <PageHeader title="Inbox">
        <Suspense fallback={null}>
          <HeaderSync />
        </Suspense>
      </PageHeader>
      <div className="min-h-0 flex-1">
        <Suspense
          fallback={
            <div className="grid gap-2 p-4">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          }
        >
          {searchParams.then((sp) => (
            <Inbox threadId={typeof sp.t === "string" ? sp.t : null} />
          ))}
        </Suspense>
      </div>
    </div>
  )
}
