"use client"

import { formatDistanceToNow } from "date-fns"
import { InboxIcon, MailIcon } from "lucide-react"
import Link from "next/link"

import { ThreadView } from "@/components/email/thread-view"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import type { ThreadWithMessages } from "@/lib/data/email"
import type { Listing, Photo } from "@/lib/db/schema"

export function ListingEmails({
  listing,
  threads,
}: {
  listing: Listing
  threads: ThreadWithMessages[]
  photo: Photo | null
}) {
  const address = listing.address ? `${listing.address}${listing.unit ? ` #${listing.unit}` : ""}` : null

  if (threads.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MailIcon />
          </EmptyMedia>
          <EmptyTitle>No emails yet</EmptyTitle>
          <EmptyDescription>
            Agent emails that mention this address, link to this listing, or come from its agent show up here
            automatically. Emails that might be about it wait in the Inbox for you to confirm.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button nativeButton={false} variant="outline" render={<Link href="/inbox" />}>
            <InboxIcon />
            Open inbox
          </Button>
          <Button nativeButton={false} variant="ghost" render={<Link href="/settings#gmail" />}>
            Gmail settings
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  return (
    <Accordion defaultValue={[threads[0].id]} multiple className="rounded-xl border">
      {threads.map((thread) => (
        <AccordionItem key={thread.id} value={thread.id} className="px-4">
          <AccordionTrigger>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
              <span className="flex items-center gap-2 truncate">
                {thread.unread ? <span className="size-2 shrink-0 rounded-full bg-primary" /> : null}
                <span className="truncate">{thread.subject ?? "(no subject)"}</span>
              </span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {thread.messages.length} message{thread.messages.length === 1 ? "" : "s"}
                {thread.lastMessageAt ? ` · ${formatDistanceToNow(new Date(thread.lastMessageAt), { addSuffix: true })}` : ""}
              </span>
            </span>
            {thread.matchStatus === "auto" ? (
              <Badge variant="outline" className="mr-2 hidden sm:inline-flex">
                Auto-matched
              </Badge>
            ) : null}
          </AccordionTrigger>
          <AccordionContent>
            <ThreadView thread={thread} address={address} className="pb-2" />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
