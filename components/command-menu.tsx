"use client"

import { BuildingIcon, ColumnsIcon, InboxIcon, LayoutGridIcon, LinkIcon, MapIcon, PlusIcon, SearchIcon, SettingsIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { Kbd } from "@/components/ui/kbd"
import { toast } from "@/components/ui/toast"
import { importListingFromUrl } from "@/lib/actions/listings"

type Option = { id: string; label: string; detail: string | null }

const PAGES = [
  { href: "/listings", label: "Listings", icon: LayoutGridIcon },
  { href: "/map", label: "Map", icon: MapIcon },
  { href: "/inbox", label: "Inbox", icon: InboxIcon },
  { href: "/compare", label: "Compare", icon: ColumnsIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
]

/** ⌘K: jump to a listing or page, or paste a listing link to save it. */
export function CommandMenu({ listings }: { listings: Option[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [pending, startTransition] = useTransition()
  const isUrl = /^https?:\/\/\S+$/.test(query.trim())

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  const go = (href: string) => {
    setOpen(false)
    setQuery("")
    router.push(href)
  }

  const save = () =>
    startTransition(async () => {
      const result = await importListingFromUrl(query.trim())
      if (!result.ok) return void toast.add({ title: "Couldn't add listing", description: result.error, type: "error" })
      toast.add({ title: result.data.created ? "Listing added" : "Already saved", type: "success" })
      go(`/listings/${result.data.id}`)
    })

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="w-full justify-start text-muted-foreground group-data-[collapsible=icon]:hidden"
      >
        <SearchIcon />
        Search or paste link
        <Kbd className="ml-auto">⌘K</Kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Search listings">
        <Command>
          <CommandInput placeholder="Search listings, or paste a listing link…" value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            {isUrl ? (
              <CommandGroup heading="Save">
                <CommandItem value={query} onSelect={save} disabled={pending}>
                  <LinkIcon />
                  Save this listing
                  <CommandShortcut>↵</CommandShortcut>
                </CommandItem>
              </CommandGroup>
            ) : null}
            {listings.length ? (
              <CommandGroup heading="Listings">
                {listings.map((l) => (
                  <CommandItem key={l.id} value={`${l.label} ${l.detail ?? ""} ${l.id}`} onSelect={() => go(`/listings/${l.id}`)}>
                    <BuildingIcon />
                    <span className="truncate">{l.label}</span>
                    {l.detail ? <span className="ml-auto truncate text-xs text-muted-foreground">{l.detail}</span> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            <CommandSeparator />
            <CommandGroup heading="Go to">
              <CommandItem onSelect={() => go("/listings/new")}>
                <PlusIcon />
                New listing by hand
              </CommandItem>
              {PAGES.map((p) => (
                <CommandItem key={p.href} onSelect={() => go(p.href)}>
                  <p.icon />
                  {p.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
