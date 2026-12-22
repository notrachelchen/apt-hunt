import "server-only"
import { attachDatabasePool } from "@vercel/functions"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import * as schema from "./schema"

const globalForDb = globalThis as unknown as { pool?: Pool }

function createPool() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 })
  // Lets Vercel close idle connections before a function instance is suspended.
  attachDatabasePool(pool)
  return pool
}

// Reuse the pool across hot reloads in development.
const pool = globalForDb.pool ?? createPool()
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool

export const db = drizzle({ client: pool, schema, casing: "snake_case" })
export type Db = typeof db
