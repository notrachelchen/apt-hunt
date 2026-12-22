import "server-only"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"

import { auth } from "@/lib/auth"

export type SessionUser = {
  id: string
  email: string
  name: string
  image?: string | null
}

/** Local development only: lets the UI run before Google OAuth credentials exist. */
export function isDevBypass() {
  return process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_BYPASS === "1"
}

const DEV_USER: SessionUser = { id: "dev", email: "dev@localhost", name: "Dev user" }

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (isDevBypass()) return DEV_USER
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
})

/** Call at the top of every server data access path. Redirects to /login when signed out. */
export async function requireUser() {
  const user = await getSessionUser()
  if (!user) redirect("/login")
  return user
}
