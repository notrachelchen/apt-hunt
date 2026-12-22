import { browser } from "wxt/browser"

import { api, getConfig, setSavedBadge } from "@/lib/api"

const LISTING_SITES = /^https:\/\/([\w-]+\.)?(streeteasy\.com|zillow\.com|renthop\.com|apartments\.com|craigslist\.org)\//

/** Show ✓ on the toolbar icon when the current listing page is already in AptHunt. */
export default defineBackground(() => {
  browser.tabs.onUpdated.addListener(async (tabId, info, tab) => {
    if (info.status !== "complete" || !tab.url || !LISTING_SITES.test(tab.url)) return
    const config = await getConfig()
    if (!config) return
    try {
      const { listing } = await api.lookup(config, tab.url)
      await setSavedBadge(tabId, Boolean(listing))
    } catch {
      // AptHunt unreachable or token revoked; leave the badge alone.
    }
  })
})
