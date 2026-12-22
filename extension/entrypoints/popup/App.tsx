import { BuildingIcon, CheckCircle2Icon, ExternalLinkIcon, RefreshCwIcon, SettingsIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { browser } from "wxt/browser"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { api, capturePage, getConfig, setConfig, setSavedBadge, STATUSES, type Config, type SavedListing } from "@/lib/api"

type Tab = { id: number; url: string; title: string }

const money = (n: number | null) => (n == null ? null : `$${n.toLocaleString("en-US")}`)

export default function App() {
  const [config, setConfigState] = useState<Config | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab | null>(null)
  const [listing, setListing] = useState<SavedListing | null>(null)
  const [busy, setBusy] = useState<"lookup" | "save" | null>("lookup")
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    void (async () => {
      const [cfg, [active]] = await Promise.all([getConfig(), browser.tabs.query({ active: true, currentWindow: true })])
      setConfigState(cfg)
      if (active?.id != null && active.url) setTab({ id: active.id, url: active.url, title: active.title ?? "" })
      if (!cfg || !active?.url?.startsWith("http")) return setBusy(null)
      try {
        setListing((await api.lookup(cfg, active.url)).listing)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
      setBusy(null)
    })()
  }, [])

  const save = async () => {
    if (!config || !tab) return
    setBusy("save")
    setError(null)
    try {
      const results = await browser.scripting.executeScript({ target: { tabId: tab.id }, func: capturePage })
      const page = results[0]?.result
      if (!page) throw new Error("Couldn't read this page.")
      const saved = await api.save(config, page)
      setListing(saved.listing)
      await setSavedBadge(tab.id, true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(null)
  }

  if (config === undefined) return <Shell><Spinner className="mx-auto my-8" /></Shell>
  if (!config || editing) {
    return (
      <Shell>
        <SettingsForm
          initial={config}
          onSaved={(c) => {
            setConfigState(c)
            setEditing(false)
          }}
        />
      </Shell>
    )
  }

  const onWebPage = tab?.url.startsWith("http")
  return (
    <Shell onSettings={() => setEditing(true)}>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {busy === "lookup" ? (
        <Spinner className="mx-auto my-6" />
      ) : listing ? (
        <SavedCard listing={listing} config={config} onUpdate={save} updating={busy === "save"} />
      ) : (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            {onWebPage ? (
              <>
                Save <span className="font-medium text-foreground">{tab?.title || "this page"}</span> with its price, photos and
                details.
              </>
            ) : (
              "Open a listing page to save it."
            )}
          </p>
          <Button size="lg" onClick={save} disabled={!onWebPage || busy === "save"}>
            {busy === "save" ? <Spinner /> : <BuildingIcon />}
            Save to AptHunt
          </Button>
        </div>
      )}
    </Shell>
  )
}

function Shell({ children, onSettings }: { children: React.ReactNode; onSettings?: () => void }) {
  return (
    <div className="grid gap-3 p-3">
      <div className="flex items-center gap-2">
        <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <BuildingIcon className="size-4" />
        </div>
        <span className="font-semibold">AptHunt</span>
        {onSettings ? (
          <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Settings" onClick={onSettings}>
            <SettingsIcon />
          </Button>
        ) : null}
      </div>
      <Separator />
      {children}
    </div>
  )
}

function SavedCard({
  listing,
  config,
  onUpdate,
  updating,
}: {
  listing: SavedListing
  config: Config
  onUpdate: () => void
  updating: boolean
}) {
  const [status, setStatus] = useState(listing.status)
  const rent = listing.netEffectiveRent ?? listing.grossRent
  const facts = [
    listing.beds == null ? null : listing.beds === 0 ? "Studio" : `${listing.beds} bd`,
    listing.baths == null ? null : `${listing.baths} ba`,
    listing.sqft ? `${listing.sqft} ft²` : null,
    listing.neighborhood,
  ].filter(Boolean)

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
        <CheckCircle2Icon className="size-4" />
        Saved in AptHunt
      </div>
      <Card size="sm" className="gap-0 py-0">
        {listing.photo ? (
          <img src={listing.photo} alt="" referrerPolicy="no-referrer" className="aspect-[16/9] w-full object-cover" />
        ) : null}
        <CardContent className="grid gap-0.5 p-3">
          <span className="text-lg font-semibold tabular-nums">{money(rent) ?? "Price unknown"}</span>
          <span className="truncate text-sm font-medium">
            {listing.address ? `${listing.address}${listing.unit ? ` #${listing.unit}` : ""}` : "Address unknown"}
          </span>
          <span className="truncate text-xs text-muted-foreground">{facts.join(" · ")}</span>
        </CardContent>
      </Card>
      <Field>
        <FieldLabel>Status</FieldLabel>
        <Select
          items={STATUSES}
          value={status}
          onValueChange={async (value) => {
            if (!value) return
            setStatus(value)
            await api.setStatus(config, listing.id, value).catch(() => setStatus(listing.status))
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onUpdate} disabled={updating}>
          {updating ? <Spinner /> : <RefreshCwIcon />}
          Update details
        </Button>
        <Button nativeButton={false} render={<a href={listing.url} target="_blank" rel="noreferrer" />}>
          Open
          <ExternalLinkIcon />
        </Button>
      </div>
    </div>
  )
}

function SettingsForm({ initial, onSaved }: { initial: Config | null; onSaved: (config: Config) => void }) {
  const [appUrl, setAppUrl] = useState(initial?.appUrl ?? "http://localhost:3000")
  const [token, setToken] = useState(initial?.token ?? "")
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    let origin: string
    try {
      origin = new URL(appUrl).origin
    } catch {
      return setError("Enter the full URL, like https://apthunt.vercel.app")
    }
    // Custom domains aren't in the manifest's host list; ask for access to this one.
    const granted = await browser.permissions.request({ origins: [`${origin}/*`] }).catch(() => false)
    if (!granted) return setError(`Allow access to ${origin} so the extension can save listings there.`)
    const config = { appUrl: origin, token }
    try {
      await api.lookup(config, "https://streeteasy.com/")
    } catch (e) {
      return setError(e instanceof Error ? e.message : "Couldn't reach AptHunt")
    }
    await setConfig(config)
    onSaved(config)
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <FieldGroup className="gap-3">
        <Field>
          <FieldLabel htmlFor="app-url">AptHunt URL</FieldLabel>
          <Input id="app-url" value={appUrl} onChange={(e) => setAppUrl(e.target.value)} placeholder="https://apthunt.vercel.app" />
        </Field>
        <Field>
          <FieldLabel htmlFor="token">API token</FieldLabel>
          <Input id="token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="aht_…" className="font-mono text-xs" />
          <FieldDescription>Generate one in AptHunt under Settings → Chrome extension.</FieldDescription>
        </Field>
      </FieldGroup>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" disabled={!appUrl || !token}>
        Connect
      </Button>
    </form>
  )
}
