import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "wxt"

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: "AptHunt",
    description: "Save apartment listings to AptHunt in one click.",
    permissions: ["activeTab", "scripting", "storage"],
    // Listing sites (to show ✓ on pages you've saved) and where AptHunt runs.
    host_permissions: [
      "http://localhost:3000/*",
      "https://*.vercel.app/*",
      "https://streeteasy.com/*",
      "https://*.streeteasy.com/*",
      "https://*.zillow.com/*",
      "https://*.renthop.com/*",
      "https://*.apartments.com/*",
      "https://*.craigslist.org/*",
    ],
    // A custom AptHunt domain is requested at runtime from the settings screen.
    optional_host_permissions: ["https://*/*"],
    action: { default_title: "Save to AptHunt" },
  },
})
