import { cn } from "@/lib/utils"
import { routeColor, routeTextColor } from "@/lib/subway"

/** Round MTA-style route bullet. Express routes (e.g. "6X") render as diamonds. */
export function SubwayBullet({
  route,
  color,
  textColor,
  size = "md",
  className,
}: {
  route: string
  color?: string
  textColor?: string
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const express = /X$/.test(route) && route.length <= 3
  const label = express ? route.slice(0, -1) : route
  const isBus = label.length > 2
  return (
    <span
      title={`${route} train`}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-bold leading-none",
        isBus ? "rounded-md px-1.5" : express ? "rotate-45 rounded-[3px]" : "rounded-full",
        size === "sm" && (isBus ? "h-4 text-[9px]" : "size-4 text-[10px]"),
        size === "md" && (isBus ? "h-5 text-[10px]" : "size-5 text-xs"),
        size === "lg" && (isBus ? "h-7 text-xs" : "size-7 text-sm"),
        className
      )}
      style={{ backgroundColor: color ?? routeColor(label), color: textColor ?? routeTextColor(label) }}
    >
      <span className={express ? "-rotate-45" : undefined}>{label}</span>
    </span>
  )
}
