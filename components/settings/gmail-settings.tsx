"use client"

import { formatDistanceToNow } from "date-fns"
import { CheckCircle2Icon, MailIcon, WandSparklesIcon } from "lucide-react"
import { useState, useTransition } from "react"

import { DatePicker } from "@/components/date-picker"
import { SyncButton } from "@/components/email/sync-button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { rematch, updateGmailSettings } from "@/lib/actions/email"
import { authClient } from "@/lib/auth-client"
import type { AppSettings } from "@/lib/db/schema"
import { GMAIL_SCOPES } from "@/lib/google-scopes"

export function GmailSettings({
  status,
  settings,
  devBypass,
}: {
  status: { connected: boolean; emailAddress: string | null; lastSyncAt: Date | null; lastError: string | null; pending: number }
  settings: AppSettings
  devBypass: boolean
}) {
  const [pending, startTransition] = useTransition()
  const [connecting, setConnecting] = useState(false)

  const save = (patch: Parameters<typeof updateGmailSettings>[0]) =>
    startTransition(async () => {
      const result = await updateGmailSettings(patch)
      if (!result.ok) toast.add({ title: "Couldn't save", description: result.error, type: "error" })
    })

  const connect = async () => {
    setConnecting(true)
    const { error } = await authClient.linkSocial({
      provider: "google",
      scopes: GMAIL_SCOPES,
      callbackURL: "/settings?gmail=connected#gmail",
    })
    if (error) {
      setConnecting(false)
      toast.add({ title: "Couldn't connect Gmail", description: error.message, type: "error" })
    }
  }

  return (
    <div className="grid gap-5">
      {status.connected ? (
        <div className="flex flex-wrap items-center gap-3">
          <CheckCircle2Icon className="size-5 text-emerald-600" />
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-medium">Connected{status.emailAddress ? ` as ${status.emailAddress}` : ""}</div>
            <div className="text-muted-foreground">
              {status.lastSyncAt ? `Last synced ${formatDistanceToNow(new Date(status.lastSyncAt), { addSuffix: true })}` : "Not synced yet"}
              {status.pending ? ` · ${status.pending} emails queued` : ""}
            </div>
          </div>
          <SyncButton lastSyncAt={status.lastSyncAt} auto={false} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={connect} disabled={connecting || devBypass}>
            {connecting ? <Spinner /> : <MailIcon />}
            Connect Gmail
          </Button>
          <p className="text-sm text-muted-foreground">
            {devBypass
              ? "Sign in with Google (turn off AUTH_DEV_BYPASS) to connect Gmail."
              : "Grants read, label and send access. Only apartment-related emails are stored."}
          </p>
        </div>
      )}
      {status.lastError ? (
        <Alert variant="destructive">
          <AlertTitle>Last sync failed</AlertTitle>
          <AlertDescription className="break-all">{status.lastError}</AlertDescription>
        </Alert>
      ) : null}
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="hunt-start">Search email since</FieldLabel>
          <DatePicker
            id="hunt-start"
            className="max-w-xs"
            value={settings.huntStartDate}
            placeholder="Last 60 days"
            onChange={(huntStartDate) => save({ huntStartDate })}
          />
          <FieldDescription>When you started apartment hunting. Changing it re-runs the search of past emails.</FieldDescription>
        </Field>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="gmail-label">Label matched emails in Gmail</FieldLabel>
            <FieldDescription>Adds an &quot;AptHunt&quot; label so they&apos;re easy to find in Gmail too.</FieldDescription>
          </FieldContent>
          <Switch id="gmail-label" checked={settings.gmailLabel} disabled={pending} onCheckedChange={(gmailLabel) => save({ gmailLabel })} />
        </Field>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="gmail-archive">Move matched emails out of the Gmail inbox</FieldLabel>
            <FieldDescription>Keeps your inbox clean. They stay under the AptHunt label and here.</FieldDescription>
          </FieldContent>
          <Switch id="gmail-archive" checked={settings.gmailArchive} disabled={pending} onCheckedChange={(gmailArchive) => save({ gmailArchive })} />
        </Field>
      </FieldGroup>
      {status.connected ? (
        <Button
          variant="outline"
          className="w-fit"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await rematch()
              if (result.ok) toast.add({ title: `Matched ${result.data.linked} more thread${result.data.linked === 1 ? "" : "s"}`, type: "success" })
            })
          }
        >
          <WandSparklesIcon />
          Re-run matching on unlinked emails
        </Button>
      ) : null}
    </div>
  )
}
