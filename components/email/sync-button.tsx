"use client"

import { formatDistanceToNow } from "date-fns"
import { RefreshCwIcon } from "lucide-react"
import { useEffect, useRef, useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { syncNow } from "@/lib/actions/email"

const POLL_MS = 3 * 60_000
const FOCUS_STALE_MS = 60_000

/**
 * Manual sync button that also syncs every few minutes and when the window regains
 * focus, so new agent emails show up while the app is open.
 */
export function SyncButton({ lastSyncAt, auto = true }: { lastSyncAt: Date | null; auto?: boolean }) {
  const [pending, startTransition] = useTransition()
  const [last, setLast] = useState(lastSyncAt ? new Date(lastSyncAt) : null)
  const lastRef = useRef(last)
  const running = useRef(false)
  const runRef = useRef<(manual: boolean) => void>(() => {})

  useEffect(() => {
    runRef.current = (manual: boolean) => {
      if (running.current) return
      running.current = true
      startTransition(async () => {
        const result = await syncNow()
        running.current = false
        if (result.status === "ok") {
          const now = new Date()
          lastRef.current = now
          setLast(now)
          if (manual) {
            toast.add({
              title: result.processed ? `${result.processed} new email${result.processed === 1 ? "" : "s"}` : "Up to date",
              description: result.remaining ? `${result.remaining} more still syncing.` : undefined,
              type: "success",
            })
          }
          // A large first sync continues in the background until the queue is empty.
          if (result.remaining > 0) setTimeout(() => runRef.current(false), 1000)
        } else if (manual && result.status === "error") {
          toast.add({ title: "Sync failed", description: result.error, type: "error" })
        } else if (manual) {
          toast.add({ title: "Gmail isn't connected", description: "Connect it in Settings.", type: "warning" })
        }
      })
    }
  })

  useEffect(() => {
    if (!auto) return
    const stale = () => !lastRef.current || Date.now() - lastRef.current.getTime() > FOCUS_STALE_MS
    if (stale()) runRef.current(false)
    const interval = setInterval(() => runRef.current(false), POLL_MS)
    const onFocus = () => stale() && runRef.current(false)
    window.addEventListener("focus", onFocus)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", onFocus)
    }
  }, [auto])

  return (
    <Button variant="outline" size="sm" onClick={() => runRef.current(true)} disabled={pending}>
      {pending ? <Spinner /> : <RefreshCwIcon />}
      <span className="hidden sm:inline">
        {pending ? "Syncing…" : last ? `Synced ${formatDistanceToNow(last, { addSuffix: true })}` : "Sync"}
      </span>
    </Button>
  )
}
