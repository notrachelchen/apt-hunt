"use client"

import { ListingPhoto } from "@/components/listing-photo"
import { BuildingIcon, ImagePlusIcon, Trash2Icon } from "lucide-react"
import { useEffect, useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { addPhotoUrls, removePhoto } from "@/lib/actions/listings"
import type { Photo } from "@/lib/db/schema"
import { cn } from "@/lib/utils"

const src = (p: Photo) => p.blobUrl ?? p.sourceUrl

export function PhotoCarousel({
  listingId,
  photos,
  className,
}: {
  listingId: string
  photos: Photo[]
  className?: string
}) {
  const [api, setApi] = useState<CarouselApi>()
  const [index, setIndex] = useState(0)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    if (!api) return
    const onSelect = () => setIndex(api.selectedScrollSnap())
    api.on("select", onSelect)
    return () => {
      api.off("select", onSelect)
    }
  }, [api])

  if (photos.length === 0) {
    return (
      <div className={cn("flex aspect-[16/10] flex-col items-center justify-center gap-3 rounded-xl bg-muted", className)}>
        <BuildingIcon className="size-10 text-muted-foreground/50" />
        <AddPhotosDialog listingId={listingId} />
      </div>
    )
  }

  const current = photos[index]
  return (
    <div className={cn("group/photos relative", className)}>
      <Carousel setApi={setApi} opts={{ loop: true }} className="overflow-hidden rounded-xl">
        <CarouselContent className="ml-0">
          {photos.map((photo) => (
            <CarouselItem key={photo.id} className="pl-0">
              <div className="aspect-[16/10] bg-muted">
                <ListingPhoto src={src(photo)} className="size-full" loading="eager" />
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        {photos.length > 1 ? (
          <>
            <CarouselPrevious className="left-3 opacity-0 transition-opacity group-hover/photos:opacity-100" />
            <CarouselNext className="right-3 opacity-0 transition-opacity group-hover/photos:opacity-100" />
          </>
        ) : null}
      </Carousel>
      <div className="absolute right-3 bottom-3 flex items-center gap-1.5">
        <span className="rounded-md bg-background/80 px-2 py-0.5 text-xs tabular-nums backdrop-blur">
          {index + 1} / {photos.length}
        </span>
        <Button
          size="icon-sm"
          variant="secondary"
          aria-label="Remove this photo"
          disabled={pending}
          className="opacity-0 transition-opacity group-hover/photos:opacity-100"
          onClick={() => startTransition(async () => void (current && (await removePhoto(current.id))))}
        >
          <Trash2Icon />
        </Button>
        <AddPhotosDialog listingId={listingId} compact />
      </div>
    </div>
  )
}

function AddPhotosDialog({ listingId, compact }: { listingId: string; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [pending, startTransition] = useTransition()
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          compact ? (
            <Button size="icon-sm" variant="secondary" aria-label="Add photos" />
          ) : (
            <Button variant="outline" size="sm" />
          )
        }
      >
        <ImagePlusIcon />
        {compact ? null : "Add photo links"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add photos</DialogTitle>
          <DialogDescription>Paste image URLs, one per line. They&apos;re copied so they last after the listing comes down.</DialogDescription>
        </DialogHeader>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-32 font-mono text-xs" />
        <DialogFooter>
          <Button
            disabled={pending || !text.trim()}
            onClick={() =>
              startTransition(async () => {
                const result = await addPhotoUrls(listingId, text.split(/\s+/))
                if (!result.ok) return void toast.add({ title: result.error, type: "error" })
                setText("")
                setOpen(false)
              })
            }
          >
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
