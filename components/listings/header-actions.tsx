"use client"

import { EllipsisIcon, ExternalLinkIcon, HeartIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"

import { Rating } from "@/components/listings/field-input"
import { useListingPatch } from "@/components/listings/listing-editor"
import { StatusSelect } from "@/components/listings/status"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { deleteListing, reenrichListing } from "@/lib/actions/listings"
import type { Listing } from "@/lib/db/schema"
import { cn } from "@/lib/utils"

export function HeaderActions({ listing: initial }: { listing: Listing }) {
  const router = useRouter()
  const { listing, save } = useListingPatch(initial)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pending, startTransition] = useTransition()

  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusSelect listingId={listing.id} status={listing.status} />
      <Rating value={listing.rating} onChange={(rating) => save({ rating })} size="sm" />
      <Button
        variant="ghost"
        size="icon"
        aria-label={listing.favorite ? "Remove from favorites" : "Add to favorites"}
        onClick={() => save({ favorite: !listing.favorite })}
      >
        <HeartIcon className={cn(listing.favorite && "fill-rose-500 text-rose-500")} />
      </Button>
      {listing.sourceUrl ? (
        <Button nativeButton={false} variant="outline" render={<a href={listing.sourceUrl} target="_blank" rel="noreferrer" />}>
          Open listing
          <ExternalLinkIcon />
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="More actions" />}>
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await reenrichListing(listing.id)
                toast.add({ title: "Location, photos, commute and building data refreshed", type: "success" })
              })
            }
          >
            <RefreshCwIcon />
            Refresh enrichment
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2Icon />
            Delete listing
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this listing?</AlertDialogTitle>
            <AlertDialogDescription>
              Its photos, commute and notes are removed. Linked emails stay in Gmail and move back to Unmatched.
              To keep it for reference, set the status to Passed instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                startTransition(async () => {
                  await deleteListing(listing.id)
                  router.push("/listings")
                })
              }
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** Re-fetch the page a few times while background enrichment (geocoding, commute) finishes. */
export function RefreshWhilePending({ pending }: { pending: boolean }) {
  const router = useRouter()
  const attempts = useRef(0)
  useEffect(() => {
    if (!pending || attempts.current >= 6) return
    const timer = setTimeout(() => {
      attempts.current += 1
      router.refresh()
    }, 3000)
    return () => clearTimeout(timer)
  })
  return null
}
