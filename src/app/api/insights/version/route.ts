import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/server/require-admin"
import { getInsightsVersion } from "@/lib/server/insights-version"
import { resolveInsightsParams } from "@/lib/server/insights-params"

/**
 * GET /api/insights/version?range=&cycle=
 *
 * Returns { version } — a fingerprint of the data behind /api/insights/data.
 * The live view polls this cheap route and fetches the full payload only when
 * the version moves.
 */
export async function GET(request: Request) {
  const auth = await requireAuth()
  if (auth.error) return auth.error

  const { range, cycleKey } = resolveInsightsParams(new URL(request.url).searchParams)

  try {
    const version = await getInsightsVersion(range, cycleKey)
    const response = NextResponse.json({ version })
    response.headers.set("Cache-Control", "no-store")
    return response
  } catch (error) {
    console.error("[insights/version]", error)
    return NextResponse.json({ error: "We could not check for updates right now." }, { status: 500 })
  }
}
