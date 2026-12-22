import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { buildMime, replyReferences, replySubject } from "@/lib/email/compose"
import { addressSearchPhrases, decideMatch, mergeCandidates, scoreMessage, type MatchListing } from "@/lib/email/match"
import { extractReplyText, parseRawEmail, sanitizeEmailHtml } from "@/lib/email/parse"
import { fillTemplate, firstName } from "@/lib/email/templates"

const listing = (overrides: Partial<MatchListing>): MatchListing => ({
  id: "x",
  addrKey: null,
  unit: null,
  canonicalUrl: null,
  source: "streeteasy",
  sourceListingId: null,
  contactEmails: [],
  grossRent: null,
  active: true,
  ...overrides,
})

const L4B = listing({ id: "4b", addrKey: "245 e 13 st", unit: "4B", canonicalUrl: "https://streeteasy.com/building/245-east-13-street-new_york/4b", grossRent: 3950 })
const L2A = listing({ id: "2a", addrKey: "245 e 13 st", unit: "2A" })
const OTHER = listing({ id: "other", addrKey: "120 n 7 st", unit: "3R", contactEmails: ["jordan@exampleproperties.com"] })

describe("parseRawEmail", async () => {
  const parsed = await parseRawEmail(readFileSync(path.join(__dirname, "fixtures/emails/agent-reply.eml")))

  it("reads headers", () => {
    expect(parsed).toMatchObject({
      fromName: "Jordan Agent",
      fromEmail: "jordan@exampleproperties.com",
      replyTo: "reply+abc123@messaging.streeteasy.com",
      toEmails: ["renter@gmail.com"],
      subject: "RE: 245 East 13th Street #4B",
      rfcMessageId: "<agent-1@exampleproperties.com>",
      inReplyTo: "<renter-1@gmail.com>",
    })
  })

  it("strips quoted history from the visible text", () => {
    expect(parsed.cleanText).toContain("It's still available!")
    expect(parsed.cleanText).not.toContain("is this still available?")
  })

  it("unwraps tracking links", () => {
    expect(parsed.urls).toContain("https://streeteasy.com/building/245-east-13-street-new_york/4b?utm_source=email")
  })

  it("removes scripts and event handlers from HTML", () => {
    const html = sanitizeEmailHtml(parsed.html!)
    expect(html).not.toContain("<script")
    expect(html).not.toContain("onerror")
    expect(html).toContain('target="_blank"')
  })

  it("matches the right unit, not the other unit in the same building", () => {
    const candidates = scoreMessage(
      { subject: parsed.subject, text: parsed.text, urls: parsed.urls, fromEmail: parsed.fromEmail, replyTo: parsed.replyTo, toEmails: parsed.toEmails },
      [L4B, L2A]
    )
    expect(candidates[0]).toMatchObject({ listingId: "4b", score: 95 })
    expect(candidates.find((c) => c.listingId === "2a")?.score).toBe(40)
    expect(decideMatch(candidates)).toMatchObject({ status: "auto", listingId: "4b" })
  })
})

describe("scoreMessage", () => {
  const msg = (text: string, extra: Partial<Parameters<typeof scoreMessage>[0]> = {}) => ({
    subject: null,
    text,
    urls: [],
    fromEmail: "agent@example.com",
    replyTo: null,
    toEmails: [],
    ...extra,
  })

  it("scores an address+unit mention at 90", () => {
    expect(scoreMessage(msg("About 245 E 13th St #4B, are you free?"), [L4B])[0].score).toBe(90)
  })

  it("adds a price bonus", () => {
    expect(scoreMessage(msg("245 E 13th St #4B is $3,950/month"), [L4B])[0].score).toBe(100)
  })

  it("only suggests when the unit is missing", () => {
    const candidates = scoreMessage(msg("Loved showing you 245 East 13th Street today"), [L4B])
    expect(candidates[0].score).toBe(60)
    expect(decideMatch(candidates).status).toBe("suggested")
  })

  it("matches by agent email when nothing else is mentioned", () => {
    const candidates = scoreMessage(msg("Following up!", { fromEmail: "jordan@exampleproperties.com" }), [L4B, OTHER])
    expect(candidates[0]).toMatchObject({ listingId: "other", score: 70 })
    expect(decideMatch(candidates).status).toBe("suggested")
  })

  it("does not auto-link when two listings tie", () => {
    const a = listing({ id: "a", addrKey: "10 w 15 st" })
    const b = listing({ id: "b", addrKey: "10 w 15 st" })
    expect(decideMatch(scoreMessage(msg("Re: 10 West 15th Street"), [a, b])).status).toBe("suggested")
  })

  it("merges candidates across messages keeping the best score", () => {
    const merged = mergeCandidates([{ listingId: "a", score: 60, reasons: ["x"] }], [{ listingId: "a", score: 90, reasons: ["y"] }])
    expect(merged).toEqual([{ listingId: "a", score: 90, reasons: ["x", "y"] }])
  })
})

describe("extractReplyText", () => {
  it("cuts Outlook-style forwarded history", () => {
    expect(extractReplyText("Sounds good!\n\nFrom: Someone\nSent: Monday\nTo: me\nSubject: hi")).toBe("Sounds good!")
  })
})

describe("addressSearchPhrases", () => {
  it("generates Gmail phrase variants", () => {
    expect(addressSearchPhrases("245 e 13 st")).toEqual(['"245 east 13th"', '"245 east 13"', '"245 e 13th"', '"245 e 13"'])
    expect(addressSearchPhrases("120 broadway")).toEqual(['"120 broadway"'])
  })
})

describe("compose", () => {
  it("builds reply subject and references", () => {
    expect(replySubject("245 E 13th St")).toBe("Re: 245 E 13th St")
    expect(replySubject("RE: 245 E 13th St")).toBe("RE: 245 E 13th St")
    expect(replyReferences("<a@x> <b@x>", "<c@x>")).toBe("<a@x> <b@x> <c@x>")
  })

  it("builds a MIME reply that round-trips through the parser", async () => {
    const mime = buildMime({
      from: "renter@gmail.com",
      to: "reply+abc123@messaging.streeteasy.com",
      subject: "Re: 245 East 13th Street — #4B",
      body: "Saturday at 11 works. Thanks!",
      inReplyTo: "<agent-1@exampleproperties.com>",
      references: "<renter-1@gmail.com> <agent-1@exampleproperties.com>",
    })
    const parsed = await parseRawEmail(mime)
    expect(parsed).toMatchObject({
      subject: "Re: 245 East 13th Street — #4B",
      toEmails: ["reply+abc123@messaging.streeteasy.com"],
      inReplyTo: "<agent-1@exampleproperties.com>",
      text: "Saturday at 11 works. Thanks!",
    })
  })
})

describe("templates", () => {
  it("fills variables", () => {
    expect(fillTemplate("Hi {{agentFirstName}}, is {{address}} free?", { agentFirstName: firstName("Jordan Agent"), address: "245 E 13th St #4B" })).toBe(
      "Hi Jordan, is 245 E 13th St #4B free?"
    )
    expect(firstName("jordan@x.com")).toBe("there")
  })
})
