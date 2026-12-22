"use client"

import { BuildingIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"

/**
 * Listing photo from any host. Shows a building placeholder when there's no photo or
 * the source has gone away (listing sites delete photos once a listing comes down).
 */
export function ListingPhoto({
  src,
  className,
  iconClassName,
  loading = "lazy",
}: {
  src: string | null | undefined
  className?: string
  iconClassName?: string
  loading?: "lazy" | "eager"
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const img = useRef<HTMLImageElement>(null)

  // An image that failed before hydration never fires onError; check it once mounted.
  useEffect(() => {
    const el = img.current
    if (el && el.complete && el.naturalWidth === 0) setFailed(src ?? null)
  }, [src])

  if (!src || failed === src) {
    return (
      <div className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)}>
        <BuildingIcon className={cn("size-1/3 max-h-10 max-w-10 opacity-50", iconClassName)} />
      </div>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- photos come from many hosts
    <img
      ref={img}
      src={src}
      alt=""
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={cn("object-cover", className)}
    />
  )
}
