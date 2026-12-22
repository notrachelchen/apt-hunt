import type { QuickReplyTemplate } from "@/lib/db/schema"

export const DEFAULT_TEMPLATES: QuickReplyTemplate[] = [
  {
    id: "available",
    label: "Still available?",
    body: "Hi {{agentFirstName}},\n\nThanks for getting back to me. Is {{address}} still available? I'd love to set up a time to see it.\n\nThanks!",
  },
  {
    id: "tour",
    label: "Schedule a tour",
    body: "Hi {{agentFirstName}},\n\nI'd love to see {{address}}. Would {{tourTime}} work? I'm also flexible on other times this week.\n\nThanks!",
  },
  {
    id: "fees",
    label: "Fees & move-in costs",
    body: "Hi {{agentFirstName}},\n\nCould you share the full breakdown of move-in costs for {{address}}? Specifically: is there a broker fee (and who pays it), the security deposit, application fee, and any monthly amenity fees?\n\nThanks!",
  },
  {
    id: "pets",
    label: "Pets",
    body: "Hi {{agentFirstName}},\n\nIs {{address}} pet-friendly? Are there any restrictions on size or breed, and any pet deposit or monthly pet rent?\n\nThanks!",
  },
  {
    id: "guarantor",
    label: "Guarantors / income",
    body: "Hi {{agentFirstName}},\n\nWhat are the income and credit requirements for {{address}}? Does the landlord accept institutional guarantors like TheGuarantors or Insurent?\n\nThanks!",
  },
  {
    id: "apply",
    label: "Ready to apply",
    body: "Hi {{agentFirstName}},\n\nI'd like to apply for {{address}}. Could you send over the application and the list of documents you need?\n\nThanks!",
  },
]

export function fillTemplate(body: string, vars: Record<string, string | null | undefined>) {
  return body.replace(/\{\{(\w+)\}\}/g, (match, key: string) => vars[key] ?? "")
}

export function firstName(name: string | null | undefined) {
  if (!name) return "there"
  const first = name.replace(/["']/g, "").trim().split(/\s+/)[0]
  return first && !first.includes("@") ? first : "there"
}
