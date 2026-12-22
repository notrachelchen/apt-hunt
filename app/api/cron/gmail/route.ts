import { syncGmail } from "@/lib/email/sync"

export const maxDuration = 300

/** Daily backstop sync (Vercel Cron). The app also syncs every few minutes while open. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const results = []
  for (let pass = 0; pass < 10; pass++) {
    const result = await syncGmail()
    results.push(result)
    if (result.status !== "ok" || result.remaining === 0) break
  }
  return Response.json({ results })
}
