import { describe, expect, it } from "vitest"

import {
  addressFromStreetEasyPath,
  addressKey,
  findAddressMention,
  normalizeText,
  normalizeUnit,
  splitAddressUnit,
} from "@/lib/address/normalize"

describe("addressKey", () => {
  it.each([
    ["245 East 13th Street", "245 e 13 st"],
    ["245 E 13th St", "245 e 13 st"],
    ["245 E. 13th St., New York, NY 10003", "245 e 13 st"],
    ["245 East Thirteenth Street", "245 e thirteenth st"],
    ["100 Fifth Avenue", "100 5 ave"],
    ["1250 Avenue of the Americas", "1250 6 ave"],
    ["2340 Adam Clayton Powell Jr Blvd", "2340 7 ave"],
    ["300 Frederick Douglass Boulevard", "300 8 ave"],
    ["1 Malcolm X Blvd", "1 lenox ave"],
    ["120 B'way", "120 broadway"],
    ["37-12 31st Avenue", "37-12 31 ave"],
    ["90 Avenue A", "90 ave a"],
    ["245 East 13th Street #4B", "245 e 13 st"],
  ])("%s -> %s", (input, expected) => {
    expect(addressKey(input)).toBe(expected)
  })

  it("returns null without a house number", () => {
    expect(addressKey("East Village")).toBeNull()
  })
})

describe("splitAddressUnit", () => {
  it.each([
    ["245 E 13th St #4B", "245 E 13th St", "4B"],
    ["245 East 13th Street, Apt. 4B", "245 East 13th Street", "4B"],
    ["245 East 13th Street Unit PH", "245 East 13th Street", "PH"],
    ["37-12 31st Ave Apt 3-F", "37-12 31st Ave", "3-F"],
    ["245 East 13th Street", "245 East 13th Street", null],
  ])("%s", (input, street, unit) => {
    expect(splitAddressUnit(input)).toEqual({ street, unit })
  })
})

describe("normalizeUnit", () => {
  it.each([
    ["#4B", "4b"],
    ["Apt. 4-B", "4b"],
    ["Penthouse", "ph"],
    ["", null],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeUnit(input)).toBe(expected)
  })
})

describe("findAddressMention", () => {
  const key = "245 e 13 st"

  it("finds the address and unit in an email body", () => {
    const text = normalizeText("Hi! Thanks for your interest in 245 East 13th Street, Apt 4B. Are you free Saturday?")
    expect(findAddressMention(text, key)).toMatchObject({ key, unit: "4b" })
  })

  it("finds the address with a # unit", () => {
    const text = normalizeText("RE: 245 E 13th St #4B - showing")
    expect(findAddressMention(text, key)?.unit).toBe("4b")
  })

  it("finds the address without a unit", () => {
    const text = normalizeText("The building at 245 East 13th St. has laundry.")
    expect(findAddressMention(text, key)).toMatchObject({ unit: null })
  })

  it("does not match a different house number", () => {
    const text = normalizeText("I also have 1245 East 13th Street available")
    expect(findAddressMention(text, key)).toBeNull()
  })

  it("does not match a different street", () => {
    const text = normalizeText("245 East 135th Street")
    expect(findAddressMention(text, key)).toBeNull()
  })
})

describe("addressFromStreetEasyPath", () => {
  it("parses a Manhattan unit URL", () => {
    expect(addressFromStreetEasyPath("/building/245-east-13-street-new_york/4b")).toEqual({
      street: "245 East 13th Street",
      unit: "4B",
    })
  })

  it("parses a Queens hyphenated house number", () => {
    expect(addressFromStreetEasyPath("/building/37-12-31-avenue-queens/3f")).toEqual({
      street: "37-12 31st Avenue",
      unit: "3F",
    })
  })

  it("ignores non-building paths", () => {
    expect(addressFromStreetEasyPath("/rental/4567890")).toBeNull()
  })
})
