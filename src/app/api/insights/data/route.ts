import { NextResponse } from "next/server"
import { MOD_EMAILS, requireAuth } from "@/lib/server/require-admin"
import { buildInsightsPayload } from "@/lib/server/fetch-dashboard-data"
import { getInsightsVersion } from "@/lib/server/insights-version"
import { resolveInsightsParams } from "@/lib/server/insights-params"

export async function GET(request: Request) {
  const auth = await requireAuth()
  if (auth.error) return auth.error

  // Scope every metric to one window. Without this the org averages were
  // always all-time while the per-employee numbers rendered beside them were
  // range-filtered on the client, so the two halves of every comparison
  // silently disagreed.
  const { range, cycleKey } = resolveInsightsParams(new URL(request.url).searchParams)

  // The version rides along so the client can poll /api/insights/version and
  // compare without a second full fetch. It is read BEFORE the payload, on
  // purpose: a write landing in between then makes the version older than the
  // data, which costs one extra refetch. Read in parallel, the version could
  // be newer than the data and the client would never fetch that write.
  // A failed version check must not fail the page: null means the next poll
  // fetches in full.
  const version = await getInsightsVersion(range, cycleKey).catch(() => null)
  const result = await buildInsightsPayload(range, cycleKey)

  if (result.error || !result.data) {
    return NextResponse.json(
      { error: "We could not load insight data right now." },
      { status: 500 }
    )
  }

  // Echo both back so the client adopts the resolved values rather than trusting
  // its own state — an old client asking for range=month then renders the right
  // label instead of mislabelling cycle data.
  // Whether this viewer's replies to org feedback publish as the studio. The
  // client needs it to label the compose box honestly, and MOD_EMAILS is
  // server-only, so it has to cross the boundary as a plain boolean.
  const viewerIsOrgMod = MOD_EMAILS.includes(auth.user.email.toLowerCase())

  const response = NextResponse.json({
    ...result.data,
    range,
    cycleKey,
    viewerIsOrgMod,
    version,
  })
  response.headers.set(
    "Cache-Control",
    "private, max-age=30, stale-while-revalidate=60"
  )
  return response
}
