import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"

// Optimistic check only: real authorization happens in lib/session.ts on every data access.
export function proxy(request: NextRequest) {
  const devBypass = process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_BYPASS === "1"
  if (devBypass || getSessionCookie(request)) return NextResponse.next()
  return NextResponse.redirect(new URL("/login", request.url))
}

export const config = {
  // Everything except API routes (they authenticate themselves), the login page and static assets.
  matcher: ["/((?!api|login|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|webp|jpg)$).*)"],
}
