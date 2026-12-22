import { browser } from "wxt/browser"

export type Config = { appUrl: string; token: string }

export type SavedListing = {
  id: string
  url: string
  address: string | null
  unit: string | null
  neighborhood: string | null
  grossRent: number | null
  netEffectiveRent: number | null
  beds: number | null
  baths: number | null
  sqft: number | null
  status: string
  photo: string | null
}

export async function getConfig(): Promise<Config | null> {
  const { appUrl, token } = await browser.storage.local.get(["appUrl", "token"])
  return typeof appUrl === "string" && typeof token === "string" && appUrl && token ? { appUrl, token } : null
}

export async function setConfig(config: Config) {
  await browser.storage.local.set({ appUrl: config.appUrl.replace(/\/+$/, ""), token: config.token.trim() })
}

async function call<T>(config: Config, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${config.appUrl}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json", ...init?.headers },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `AptHunt returned ${res.status}`)
  return data as T
}

export const api = {
  lookup: (config: Config, url: string) =>
    call<{ listing: SavedListing | null }>(config, `/api/ingest/lookup?url=${encodeURIComponent(url)}`),
  save: (config: Config, page: CapturedPage) =>
    call<{ created: boolean; listing: SavedListing }>(config, "/api/ingest", { method: "POST", body: JSON.stringify(page) }),
  setStatus: (config: Config, id: string, status: string) =>
    call<{ ok: true }>(config, "/api/ingest/status", { method: "POST", body: JSON.stringify({ id, status }) }),
}

export type CapturedPage = { url: string; html: string; images: string[] }

/**
 * Runs inside the listing page (serialized by chrome.scripting), so it must be
 * self-contained. Grabs the rendered HTML plus gallery images, which are often
 * lazy-loaded and missing from the original HTML.
 */
export function capturePage(): CapturedPage {
  const images = new Set<string>()
  const add = (u: string | null | undefined) => {
    if (u && /^https?:\/\//.test(u)) images.add(u)
  }
  document.querySelectorAll("img").forEach((img) => {
    if (Math.max(img.naturalWidth, img.width) < 300) return
    const srcset = img.getAttribute("srcset")
    if (srcset) {
      const best = srcset
        .split(",")
        .map((s) => s.trim().split(/\s+/))
        .sort((a, b) => parseInt(b[1] ?? "0") - parseInt(a[1] ?? "0"))[0]
      add(best?.[0])
    }
    add(img.currentSrc || img.src)
  })
  document.querySelectorAll('meta[property="og:image"]').forEach((m) => add(m.getAttribute("content")))

  let html = document.documentElement.outerHTML
  // Vercel caps request bodies at 4.5 MB; styles and inline SVG never carry listing data.
  if (html.length > 3_500_000) html = html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<svg[\s\S]*?<\/svg>/gi, "")
  return { url: location.href, html: html.slice(0, 4_000_000), images: [...images].slice(0, 60) }
}

export const STATUSES = [
  { value: "saved", label: "Saved" },
  { value: "contacted", label: "Contacted" },
  { value: "tour_scheduled", label: "Tour scheduled" },
  { value: "toured", label: "Toured" },
  { value: "applying", label: "Applying" },
  { value: "applied", label: "Applied" },
  { value: "approved", label: "Approved" },
  { value: "signed", label: "Signed" },
  { value: "rejected", label: "Rejected" },
  { value: "passed", label: "Passed" },
  { value: "off_market", label: "Off market" },
]

export async function setSavedBadge(tabId: number, saved: boolean) {
  await browser.action.setBadgeText({ tabId, text: saved ? "✓" : "" })
  if (saved) await browser.action.setBadgeBackgroundColor({ tabId, color: "#16a34a" })
}
