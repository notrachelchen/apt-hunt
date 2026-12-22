"use client"

import { format, isThisYear, isToday } from "date-fns"
import { ChevronDownIcon, SendIcon, SparklesIcon } from "lucide-react"
import { useEffect, useRef, useState, useTransition } from "react"

import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Kbd } from "@/components/ui/kbd"
import { Label } from "@/components/ui/label"
import { Message, MessageContent, MessageFooter, MessageGroup, MessageHeader } from "@/components/ui/message"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { markRead, reply } from "@/lib/actions/email"
import type { EmailMessage, QuickReplyTemplate } from "@/lib/db/schema"
import type { ThreadWithMessages } from "@/lib/data/email"
import { DEFAULT_TEMPLATES, fillTemplate, firstName } from "@/lib/email/templates"
import { cn } from "@/lib/utils"

function when(date: Date) {
  const d = new Date(date)
  if (isToday(d)) return format(d, "h:mm a")
  return format(d, isThisYear(d) ? "MMM d, h:mm a" : "MMM d yyyy, h:mm a")
}

/** Original email in a sandboxed frame: no scripts, no access to the app. */
function EmailFrame({ message }: { message: EmailMessage }) {
  const srcDoc = message.html
    ? `<!doctype html><html><head><base target="_blank"><meta name="referrer" content="no-referrer"><style>body{font:14px/1.5 -apple-system,system-ui,sans-serif;color:#111;margin:12px;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${message.html}</body></html>`
    : null
  if (!srcDoc) {
    return <pre className="max-h-96 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap">{message.text}</pre>
  }
  return (
    <iframe
      title={`Original email: ${message.subject ?? ""}`}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={srcDoc}
      className="h-[28rem] w-full rounded-md border bg-white"
    />
  )
}

function ThreadMessage({ message }: { message: EmailMessage }) {
  const outgoing = message.direction === "out"
  const text = message.cleanText?.trim() || message.snippet || "(no text)"
  return (
    <Message align={outgoing ? "end" : "start"}>
      <MessageContent>
        <MessageHeader>
          {outgoing ? "You" : (message.fromName ?? message.fromEmail)} · {when(message.sentAt)}
        </MessageHeader>
        <Bubble variant={outgoing ? "default" : "muted"} className="max-w-[90%] sm:max-w-[80%]">
          <BubbleContent className="whitespace-pre-wrap">{text}</BubbleContent>
        </Bubble>
        <MessageFooter>
          <Collapsible className="w-full">
            <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground data-panel-open:[&_svg]:rotate-180">
              Show full email
              <ChevronDownIcon className="size-3 transition-transform" />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-2 w-full">
              <EmailFrame message={message} />
            </CollapsibleContent>
          </Collapsible>
        </MessageFooter>
      </MessageContent>
    </Message>
  )
}

export function ThreadView({
  thread,
  address,
  templates = DEFAULT_TEMPLATES,
  className,
}: {
  thread: ThreadWithMessages
  address: string | null
  templates?: QuickReplyTemplate[]
  className?: string
}) {
  const [body, setBody] = useState("")
  const [includeQuote, setIncludeQuote] = useState(true)
  const [pending, startTransition] = useTransition()
  const markedRead = useRef(false)
  const textarea = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (thread.unread && !markedRead.current) {
      markedRead.current = true
      void markRead(thread.id)
    }
  }, [thread.id, thread.unread])

  const lastIncoming = [...thread.messages].reverse().find((m) => m.direction === "in")
  const vars = {
    agentFirstName: firstName(lastIncoming?.fromName),
    address: address ?? "the apartment",
    tourTime: "[day] at [time]",
  }

  const send = () =>
    startTransition(async () => {
      const result = await reply(thread.id, body, includeQuote)
      if (!result.ok) return void toast.add({ title: "Couldn't send", description: result.error, type: "error" })
      setBody("")
      toast.add({ title: "Reply sent", description: "It's in the same Gmail thread.", type: "success" })
    })

  return (
    <div className={cn("grid gap-4", className)}>
      <MessageGroup className="grid gap-4">
        {thread.messages.map((m) => (
          <ThreadMessage key={m.id} message={m} />
        ))}
      </MessageGroup>
      <div className="grid gap-2 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <SparklesIcon className="size-3.5 text-muted-foreground" />
          {templates.map((t) => (
            <Button
              key={t.id}
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                setBody(fillTemplate(t.body, vars))
                requestAnimationFrame(() => textarea.current?.focus())
              }}
            >
              {t.label}
            </Button>
          ))}
        </div>
        <Textarea
          ref={textarea}
          value={body}
          placeholder={`Reply to ${lastIncoming?.fromName ?? lastIncoming?.fromEmail ?? "agent"}…`}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && body.trim()) send()
          }}
          className="min-h-28"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
            <Switch size="sm" checked={includeQuote} onCheckedChange={setIncludeQuote} />
            Quote their last message
          </Label>
          <Button onClick={send} disabled={pending || !body.trim()}>
            {pending ? <Spinner /> : <SendIcon />}
            Send
            <Kbd className="hidden bg-primary-foreground/15 text-primary-foreground sm:inline-flex">⌘↵</Kbd>
          </Button>
        </div>
      </div>
    </div>
  )
}
