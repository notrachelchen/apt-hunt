import lineColors from "@/data/line-colors.json"

const COLORS = lineColors as Record<string, string>

// Yellow N/Q/R/W bullets use dark text; everything else uses white.
const DARK_TEXT = new Set(["N", "Q", "R", "W"])

const ROUTE_ORDER = "1234567ACEBDFMGJZLNQRWS"

export function routeColor(route: string) {
  return COLORS[route] ?? COLORS[route.replace(/X$/, "")] ?? "#7C858C"
}

export function routeTextColor(route: string) {
  return DARK_TEXT.has(route) ? "#111111" : "#ffffff"
}

export function sortRoutes(routes: string[]) {
  return [...routes].sort((a, b) => {
    const ia = ROUTE_ORDER.indexOf(a[0])
    const ib = ROUTE_ORDER.indexOf(b[0])
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b)
  })
}
