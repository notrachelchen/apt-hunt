import "server-only"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"

import { db } from "@/lib/db"
import * as schema from "@/lib/db/schema"

export { GMAIL_SCOPES } from "@/lib/google-scopes"

/** Comma-separated list, e.g. you and a roommate hunting together. */
export function allowedEmails() {
  return (process.env.ALLOWED_EMAIL ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      // Needed for a refresh token so Gmail sync keeps working in the background.
      accessType: "offline",
      prompt: "select_account consent",
    },
  },
  account: {
    encryptOAuthTokens: true,
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (!allowedEmails().includes(user.email.toLowerCase())) {
            throw new APIError("FORBIDDEN", { message: "This account isn't allowed to use AptHunt." })
          }
          return { data: user }
        },
      },
    },
  },
  plugins: [nextCookies()],
})
