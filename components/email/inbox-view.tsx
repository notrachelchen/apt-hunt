"use client"

import { ListingPhoto } from "@/components/listing-photo"
import { formatDistanceToNowStrict } from "date-fns"
import { ArrowLeftIcon, ExternalLinkIcon, EyeOffIcon, LinkIcon, MailQuestionIcon, UnlinkIcon } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMemo, useTransition } from "react"

import { ListingPicker, type ListingOption } from "@/components/email/listing-picker"
import { ThreadView } from "@/components/email/thread-view"
import { StatusBadge } from "@/components/listings/status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { ignoreThread, linkThread, unlinkThread } from "@/lib/actions/email"
import type { InboxListing, InboxThread, ThreadWithMessages } from "@/lib/data/email"
import type { QuickReplyTemplate } from "@/lib/db/schema"
import { bedsLabel, formatMoney } from "@/lib/listing-fields"
import { cn } from "@/lib/utils"

type Tab = "listings" | "review" | "other"

const label = (l: Pick<InboxListing, "address" | "unit" | "title">) =>
  l.address ? `${l.address}${l.unit ? ` #${l.unit}` : ""}` : (l.title ?? "Untitled listing")

function tabOf(t: Pick<InboxThread, "matchStatus">): Tab {
  if (t.matchStatus === "auto" || t.matchStatus === "confirmed") return "listings"
  if (t.matchStatus === "suggested") return "review"
  return "other"
}

export function InboxView({
  threads,
  listings,
  allListings,
  selected,
  templates,
}: {
  threads: InboxThread[]
  listings: Record<string, InboxListing>
  allListings: ListingOption[]
  selected: ThreadWithMessages | null
  templates?: QuickReplyTemplate[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const tab = (params.get("tab") as Tab | null) ?? (selected ? tabOf(selected) : "listings")

  const go = (next: { t?: string | null; tab?: Tab }) => {
    const sp = new URLSearchParams(params.toString())
    if (next.t) sp.set("t", next.t)
    else if (next.t === null) sp.delete("t")
    if (next.tab) sp.set("tab", next.tab)
    router.push(`${pathname}?${sp.toString()}`, { scroll: false })
  }

  const counts = useMemo(() => {
    const c = { listings: 0, review: 0, other: 0 }
    for (const t of threads) c[tabOf(t)] += t.unread || tabOf(t) !== "listings" ? 1 : 0
    return c
  }, [threads])

  const visible = threads.filter((t) => tabOf(t) === tab)
  const grouped = useMemo(() => {
    if (tab !== "listings") return [{ key: tab, listing: null as InboxListing | null, threads: visible }]
    const groups = new Map<string, InboxThread[]>()
    for (const t of visible) groups.set(t.listingId!, [...(groups.get(t.listingId!) ?? []), t])
    return [...groups.entries()].map(([id, ts]) => ({ key: id, listing: listings[id] ?? null, threads: ts }))
  }, [tab, visible, listings])

  const list = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-2">
        <Tabs value={tab} onValueChange={(v) => go({ tab: v as Tab, t: null })}>
          <TabsList className="w-full">
            <TabsTrigger value="listings">
              By listing
              {counts.listings ? <Badge className="tabular-nums">{counts.listings}</Badge> : null}
            </TabsTrigger>
            <TabsTrigger value="review">
              Needs review
              {counts.review ? <Badge className="tabular-nums">{counts.review}</Badge> : null}
            </TabsTrigger>
            <TabsTrigger value="other">Other</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {tab === "review"
              ? "Nothing to review. Emails that might be about a listing wait here for you to confirm."
              : tab === "other"
                ? "Emails from listing sites that didn't match a listing show up here."
                : "No linked emails yet."}
          </p>
        ) : (
          grouped.map((group) => (
            <div key={group.key} className="border-b last:border-b-0">
              {group.listing ? (
                <div className="flex items-center gap-2 px-3 pt-3 pb-1">
                  <Thumb src={group.listing.photo} className="size-7 rounded-md" />
                  <span className="truncate text-xs font-semibold">{label(group.listing)}</span>
                </div>
              ) : null}
              {group.threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => go({ t: t.id })}
                  className={cn(
                    "grid w-full gap-0.5 px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted/60",
                    selected?.id === t.id && "bg-muted"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {t.unread ? <span className="size-2 shrink-0 rounded-full bg-primary" /> : null}
                    <span className={cn("flex-1 truncate", t.unread && "font-semibold")}>{t.lastFrom ?? "Unknown sender"}</span>
                    {t.lastMessageAt ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDistanceToNowStrict(new Date(t.lastMessageAt))}
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate text-xs">{t.subject ?? "(no subject)"}</div>
                  <div className="line-clamp-1 text-xs text-muted-foreground">{t.snippet}</div>
                  {tab === "review" && t.candidates[0] && listings[t.candidates[0].listingId] ? (
                    <div className="mt-1 truncate text-xs text-muted-foreground">
                      Maybe: {label(listings[t.candidates[0].listingId])}
                    </div>
                  ) : null}
                </button>
              ))}
            </div>
          ))
        )}
      </ScrollArea>
    </div>
  )

  const detail = selected ? (
    <ThreadPane
      key={selected.id}
      thread={selected}
      listings={listings}
      allListings={allListings}
      templates={templates}
      onBack={() => go({ t: null })}
    />
  ) : (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MailQuestionIcon />
        </EmptyMedia>
        <EmptyTitle>Pick a conversation</EmptyTitle>
        <EmptyDescription>Each email shows the apartment it&apos;s about right above it.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )

  return (
    <>
      {/* Phones: list or thread, one at a time. */}
      <div className="h-full md:hidden">{selected ? detail : list}</div>
      <ResizablePanelGroup orientation="horizontal" className="hidden h-full md:flex">
        <ResizablePanel defaultSize="34%" minSize="24%" maxSize="50%">
          {list}
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize="66%">{detail}</ResizablePanel>
      </ResizablePanelGroup>
    </>
  )
}

function Thumb({ src, className }: { src: string | null; className?: string }) {
  return <ListingPhoto src={src} className={cn("shrink-0", className)} iconClassName="size-1/2" />
}

function ThreadPane({
  thread,
  listings,
  allListings,
  templates,
  onBack,
}: {
  thread: ThreadWithMessages
  listings: Record<string, InboxListing>
  allListings: ListingOption[]
  templates?: QuickReplyTemplate[]
  onBack: () => void
}) {
  const [pending, startTransition] = useTransition()
  const listing = thread.listingId ? listings[thread.listingId] : null
  const linked = thread.matchStatus === "auto" || thread.matchStatus === "confirmed"

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    startTransition(async () => {
      const result = await fn()
      if (!result.ok) toast.add({ title: "Something went wrong", description: result.error, type: "error" })
      else toast.add({ title: success, type: "success" })
    })

  return (
    <ScrollArea className="h-full">
      <div className="mx-auto grid max-w-3xl gap-4 p-4">
        <div className="flex items-start gap-2">
          <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={onBack} aria-label="Back">
            <ArrowLeftIcon />
          </Button>
          <h2 className="flex-1 text-lg font-semibold">{thread.subject ?? "(no subject)"}</h2>
          {pending ? <Spinner /> : null}
        </div>

        {linked && listing ? (
          <Card size="sm" className="sticky top-0 z-10 flex-row items-center gap-3 px-3 shadow-sm">
            <Thumb src={listing.photo} className="size-16 rounded-lg" />
            <CardContent className="grid min-w-0 flex-1 gap-0.5 px-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{label(listing)}</span>
                <StatusBadge status={listing.status} className="hidden sm:inline-flex" />
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {[formatMoney(listing.netEffectiveRent ?? listing.grossRent), bedsLabel(listing.beds), listing.neighborhood]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
              <div className="text-xs text-muted-foreground">
                {thread.matchStatus === "auto" ? `Matched automatically: ${thread.matchMethod ?? ""}` : "Linked by you"}
              </div>
            </CardContent>
            <div className="flex shrink-0 gap-1">
              <Button nativeButton={false} size="sm" variant="outline" render={<Link href={`/listings/${listing.id}`} />}>
                <ExternalLinkIcon />
                <span className="hidden sm:inline">Listing</span>
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Unlink from this listing"
                onClick={() => act(() => unlinkThread(thread.id), "Unlinked")}
              >
                <UnlinkIcon />
              </Button>
            </div>
          </Card>
        ) : (
          <Card size="sm">
            <CardContent className="grid gap-3">
              <div className="text-sm font-medium">Which apartment is this about?</div>
              {thread.candidates.length ? (
                <div className="flex flex-wrap gap-2">
                  {thread.candidates.slice(0, 3).map((c) =>
                    listings[c.listingId] ? (
                      <Button
                        key={c.listingId}
                        variant="outline"
                        size="sm"
                        className="h-auto py-1.5"
                        disabled={pending}
                        onClick={() => act(() => linkThread(thread.id, c.listingId), "Linked")}
                      >
                        <LinkIcon />
                        <span className="grid text-left">
                          <span>{label(listings[c.listingId])}</span>
                          <span className="text-xs font-normal text-muted-foreground">{c.reasons.join(" · ")}</span>
                        </span>
                      </Button>
                    ) : null
                  )}
                </div>
              ) : null}
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="flex-1">
                  <ListingPicker
                    options={allListings}
                    disabled={pending}
                    onSelect={(id) => act(() => linkThread(thread.id, id), "Linked")}
                  />
                </div>
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() => act(() => ignoreThread(thread.id), "Hidden from the inbox")}
                >
                  <EyeOffIcon />
                  Not apartment-related
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <ThreadView thread={thread} address={listing ? label(listing) : null} templates={templates} />
      </div>
    </ScrollArea>
  )
}
