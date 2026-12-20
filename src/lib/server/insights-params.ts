import { LEGACY_DATE_RANGE_ALIASES, type DateRange } from "@/lib/brand"
import { cycleFor, cycleFromKey } from "@/lib/cycles"

const VALID_RANGES: DateRange[] = ["cycle", "3cycles", "all"]

/**
 * Resolves ?range= and ?cycle= the same way for /api/insights/data and
 * /api/insights/version, so a version always describes the payload it guards.
 */
export function resolveInsightsParams(params: URLSearchParams): { range: DateRange; cycleKey: string } {
  const requested = params.get("range")
  const range: DateRange = VALID_RANGES.includes(requested as DateRange)
    ? (requested as DateRange)
    : // Pre-cycle bookmarks and in-flight clients resolve to the nearest
      // equivalent rather than silently falling through to the default.
      LEGACY_DATE_RANGE_ALIASES[requested ?? ""] ?? "cycle"

  // An unparseable key must never become a NaN window: every comparison against
  // NaN is false, so the response would be empty while still returning 200.
  // cycleFromKey returns null for anything that is not a real cycle boundary.
  const requestedCycle = params.get("cycle")
  const cycleKey = (requestedCycle && cycleFromKey(requestedCycle)?.key) || cycleFor().key
  return { range, cycleKey }
}
