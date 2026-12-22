import "server-only"

import { createHash, randomBytes } from "node:crypto"

import { eq } from "drizzle-orm"

import { db } from "@/lib/db"
import { apiTokens } from "@/lib/db/schema"

const hash = (token: string) => createHash("sha256").update(token).digest("hex")

/** Personal token for the Chrome extension. Only its hash is stored; it's shown once. */
export async function createApiToken(name: string) {
  const token = `aht_${randomBytes(24).toString("base64url")}`
  await db.insert(apiTokens).values({ name, tokenHash: hash(token), prefix: token.slice(0, 8) })
  return token
}

export async function verifyApiToken(request: Request) {
  const header = request.headers.get("authorization") ?? ""
  const token = header.match(/^Bearer\s+(aht_[\w-]+)$/)?.[1]
  if (!token) return false
  const [row] = await db
    .update(apiTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiTokens.tokenHash, hash(token)))
    .returning({ id: apiTokens.id })
  return Boolean(row)
}
