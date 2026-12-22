"use client"

import { MailIcon, PhoneIcon, PlusIcon, UserIcon, XIcon } from "lucide-react"
import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Separator } from "@/components/ui/separator"
import { toast } from "@/components/ui/toast"
import { addContact, removeContact } from "@/lib/actions/listings"
import type { Contact, Listing } from "@/lib/db/schema"
import { formatMoney, monthlyPerPerson, moveInCost } from "@/lib/listing-fields"

export function ContactsCard({ listingId, contacts }: { listingId: string; contacts: (Contact & { role: string })[] }) {
  const [pending, startTransition] = useTransition()
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Agent</CardTitle>
        <CardAction>
          <AddContactDialog listingId={listingId} />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-1">
        {contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Added automatically when you link an agent&apos;s email to this listing.
          </p>
        ) : (
          contacts.map((c) => (
            <Item key={c.id} size="sm" className="px-0">
              <ItemMedia variant="icon">
                <UserIcon />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{c.name ?? c.email ?? "Unnamed"}</ItemTitle>
                <ItemDescription>{[c.brokerage, c.phone].filter(Boolean).join(" · ") || c.email}</ItemDescription>
              </ItemContent>
              <ItemActions>
                {c.phone ? (
                  <Button nativeButton={false} size="icon-sm" variant="ghost" aria-label="Call" render={<a href={`tel:${c.phone}`} />}>
                    <PhoneIcon />
                  </Button>
                ) : null}
                {c.email ? (
                  <Button nativeButton={false} size="icon-sm" variant="ghost" aria-label="Email" render={<a href={`mailto:${c.email}`} />}>
                    <MailIcon />
                  </Button>
                ) : null}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Remove contact"
                  disabled={pending}
                  onClick={() => startTransition(async () => void (await removeContact(listingId, c.id)))}
                >
                  <XIcon />
                </Button>
              </ItemActions>
            </Item>
          ))
        )}
      </CardContent>
    </Card>
  )
}

function AddContactDialog({ listingId }: { listingId: string }) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="icon-sm" variant="ghost" aria-label="Add contact" />}>
        <PlusIcon />
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          action={(form) =>
            startTransition(async () => {
              const get = (k: string) => String(form.get(k) ?? "").trim() || null
              const result = await addContact(listingId, {
                name: get("name"),
                email: get("email"),
                phone: get("phone"),
                brokerage: get("brokerage"),
              })
              if (!result.ok) return void toast.add({ title: "Couldn't add contact", description: result.error, type: "error" })
              setOpen(false)
            })
          }
        >
          <DialogHeader>
            <DialogTitle>Add contact</DialogTitle>
          </DialogHeader>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="c-name">Name</FieldLabel>
              <Input id="c-name" name="name" />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-brokerage">Brokerage</FieldLabel>
              <Input id="c-brokerage" name="brokerage" />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-email">Email</FieldLabel>
              <Input id="c-email" name="email" type="email" />
            </Field>
            <Field>
              <FieldLabel htmlFor="c-phone">Phone</FieldLabel>
              <Input id="c-phone" name="phone" type="tel" />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Add
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CostsCard({ listing, occupants }: { listing: Listing; occupants: number }) {
  const upfront = moveInCost(listing)
  const perPerson = monthlyPerPerson(listing, occupants)
  const rows = [
    ["First month", formatMoney(listing.grossRent)],
    ["Security deposit", formatMoney(listing.deposit ?? listing.grossRent)],
    [
      "Broker fee",
      listing.brokerFeePayer === "tenant"
        ? formatMoney(listing.brokerFee)
        : listing.brokerFeePayer
          ? "$0 (landlord pays)"
          : "Unknown",
    ],
    ["Application fee", formatMoney(listing.appFee ?? 20)],
    ...(listing.petFee ? [["Pet fee", formatMoney(listing.petFee)]] : []),
  ] as const
  const incomeNeeded = listing.grossRent ? listing.grossRent * (listing.incomeMultiple ?? 40) : null

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Costs</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2">
            <span className="text-muted-foreground">{label}</span>
            <span className="tabular-nums">{value ?? "—"}</span>
          </div>
        ))}
        <Separator className="my-1" />
        <div className="flex justify-between font-medium">
          <span>Due at signing</span>
          <span className="tabular-nums">{formatMoney(upfront) ?? "—"}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">
            Monthly{occupants > 1 ? ` per person (${occupants})` : ""}
          </span>
          <span className="tabular-nums">{formatMoney(perPerson) ?? "—"}</span>
        </div>
        {incomeNeeded ? (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Income needed ({listing.incomeMultiple ?? 40}×)</span>
            <span className="tabular-nums">{formatMoney(incomeNeeded)}/yr</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
