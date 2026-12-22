"use client"

import { LinkIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { importListingFromUrl } from "@/lib/actions/listings"

export function AddListingDialog({ trigger }: { trigger?: React.ReactElement }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState("")
  const [pending, startTransition] = useTransition()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const result = await importListingFromUrl(url)
      if (!result.ok) {
        toast.add({ title: "Couldn't add listing", description: result.error, type: "error" })
        return
      }
      const { id, created, needsCapture } = result.data
      toast.add({
        title: created ? "Listing added" : "Listing updated",
        description: needsCapture
          ? "This site blocks automatic import. Open the listing and click Save to AptHunt in the extension to fill in details."
          : "Location, commute and photos are being filled in.",
        type: needsCapture ? "warning" : "success",
      })
      setOpen(false)
      setUrl("")
      router.push(`/listings/${id}`)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger ?? (
            <Button>
              <PlusIcon />
              Add listing
            </Button>
          )
        }
      />
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add a listing</DialogTitle>
            <DialogDescription>
              Paste a link from StreetEasy, Zillow, Craigslist or any other site.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="listing-url">Listing link</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <LinkIcon />
              </InputGroupAddon>
              <InputGroupInput
                id="listing-url"
                type="url"
                required
                autoFocus
                placeholder="https://streeteasy.com/building/…"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </InputGroup>
            <FieldDescription>
              StreetEasy blocks server imports, so we save the address from the link. Use the Chrome extension on the
              listing page to grab the rest.
            </FieldDescription>
          </Field>
          <DialogFooter className="items-center sm:justify-between">
            <Button nativeButton={false} variant="link" className="px-0" render={<Link href="/listings/new" onClick={() => setOpen(false)} />}>
              Enter details by hand
            </Button>
            <Button type="submit" disabled={pending || !url}>
              {pending ? <Spinner /> : null}
              Add listing
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
