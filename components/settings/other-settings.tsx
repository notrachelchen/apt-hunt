"use client"

import { CopyIcon, KeyRoundIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useState, useTransition } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { createApiToken, revokeApiToken, saveTemplates, updateHousehold } from "@/lib/actions/settings"
import type { QuickReplyTemplate } from "@/lib/db/schema"
import { DEFAULT_TEMPLATES } from "@/lib/email/templates"

export function HouseholdSettings({ occupants }: { occupants: number }) {
  const [pending, startTransition] = useTransition()
  return (
    <Field className="max-w-xs">
      <FieldLabel htmlFor="occupants">People splitting rent</FieldLabel>
      <Input
        id="occupants"
        type="number"
        min={1}
        max={10}
        defaultValue={occupants}
        disabled={pending}
        onBlur={(e) => {
          const n = Number(e.target.value)
          if (n !== occupants) startTransition(async () => void (await updateHousehold(n)))
        }}
      />
      <FieldDescription>Used for the per-person monthly cost.</FieldDescription>
    </Field>
  )
}

export function TemplateSettings({ templates }: { templates: QuickReplyTemplate[] | null }) {
  const [items, setItems] = useState(templates ?? DEFAULT_TEMPLATES)
  const [pending, startTransition] = useTransition()
  const dirty = JSON.stringify(items) !== JSON.stringify(templates ?? DEFAULT_TEMPLATES)
  const update = (i: number, patch: Partial<QuickReplyTemplate>) =>
    setItems((prev) => prev.map((t, j) => (j === i ? { ...t, ...patch } : t)))

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Shown above the reply box. <code className="font-mono text-xs">{"{{agentFirstName}}"}</code>,{" "}
        <code className="font-mono text-xs">{"{{address}}"}</code> and <code className="font-mono text-xs">{"{{tourTime}}"}</code>{" "}
        are filled in for you.
      </p>
      {items.map((t, i) => (
        <div key={t.id} className="grid gap-2 rounded-lg border p-3">
          <div className="flex items-center gap-2">
            <Input value={t.label} onChange={(e) => update(i, { label: e.target.value })} className="max-w-xs font-medium" />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${t.label}`}
              className="ml-auto"
              onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
            >
              <Trash2Icon />
            </Button>
          </div>
          <Textarea value={t.body} onChange={(e) => update(i, { body: e.target.value })} className="min-h-24 text-sm" />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => setItems((prev) => [...prev, { id: crypto.randomUUID().slice(0, 8), label: "New template", body: "Hi {{agentFirstName}},\n\n" }])}
        >
          <PlusIcon />
          Add template
        </Button>
        <Button variant="ghost" onClick={() => setItems(DEFAULT_TEMPLATES)}>
          <RotateCcwIcon />
          Reset to defaults
        </Button>
        <Button
          className="ml-auto"
          disabled={!dirty || pending}
          onClick={() =>
            startTransition(async () => {
              const result = await saveTemplates(items)
              toast.add(result.ok ? { title: "Templates saved", type: "success" } : { title: "Couldn't save", description: result.error, type: "error" })
            })
          }
        >
          Save templates
        </Button>
      </div>
    </div>
  )
}

export function ExtensionSettings({
  tokens,
  appUrl,
}: {
  tokens: { id: string; name: string; prefix: string; createdAt: Date; lastUsedAt: Date | null }[]
  appUrl: string
}) {
  const [token, setToken] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.add({ title: "Copied", type: "success" }))

  return (
    <div className="grid gap-4">
      <ol className="grid list-decimal gap-1.5 pl-5 text-sm text-muted-foreground">
        <li>
          Build it: <code className="font-mono text-xs">cd extension &amp;&amp; npm install &amp;&amp; npm run build</code>
        </li>
        <li>
          In Chrome, open <code className="font-mono text-xs">chrome://extensions</code>, turn on Developer mode, click{" "}
          <span className="font-medium text-foreground">Load unpacked</span> and pick{" "}
          <code className="font-mono text-xs">extension/.output/chrome-mv3</code>.
        </li>
        <li>Open the extension&apos;s options and paste the app URL and a token from below.</li>
      </ol>
      <Field className="max-w-lg">
        <FieldLabel htmlFor="app-url">App URL</FieldLabel>
        <InputGroup>
          <InputGroupInput id="app-url" readOnly value={appUrl} />
          <InputGroupAddon align="inline-end">
            <InputGroupButton size="icon-xs" aria-label="Copy app URL" onClick={() => copy(appUrl)}>
              <CopyIcon />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </Field>
      {token ? (
        <Alert>
          <KeyRoundIcon />
          <AlertTitle>Copy this token now</AlertTitle>
          <AlertDescription className="grid gap-2">
            It won&apos;t be shown again.
            <InputGroup>
              <InputGroupInput readOnly value={token} className="font-mono text-xs" />
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="icon-xs" aria-label="Copy token" onClick={() => copy(token)}>
                  <CopyIcon />
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </AlertDescription>
        </Alert>
      ) : null}
      {tokens.length ? (
        <ItemGroup className="gap-2">
          {tokens.map((t) => (
            <Item key={t.id} variant="outline" size="sm">
              <ItemMedia variant="icon">
                <KeyRoundIcon />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {t.name} <span className="font-mono text-xs text-muted-foreground">{t.prefix}…</span>
                </ItemTitle>
                <ItemDescription>
                  Created {new Date(t.createdAt).toLocaleDateString()} ·{" "}
                  {t.lastUsedAt ? `last used ${new Date(t.lastUsedAt).toLocaleDateString()}` : "never used"}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Revoke token"
                  disabled={pending}
                  onClick={() => startTransition(async () => void (await revokeApiToken(t.id)))}
                >
                  <Trash2Icon />
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      ) : null}
      <Button
        variant="outline"
        className="w-fit"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await createApiToken("Chrome extension")
            if (result.ok) setToken(result.data.token)
          })
        }
      >
        <KeyRoundIcon />
        Generate token
      </Button>
    </div>
  )
}
