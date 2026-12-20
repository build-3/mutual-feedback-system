import { LEGACY_DATE_RANGE_ALIASES, type DateRange } from "@/lib/brand"

const VALID_RANGES: DateRange[] = ["cycle", "3cycles", "all"]

/** Reads ?range= into a valid range. Legacy month values map to cycles; junk falls back to "cycle". */
export function rangeFromParam(value: string | null): DateRange {
  if (value && VALID_RANGES.includes(value as DateRange)) return value as DateRange
  return LEGACY_DATE_RANGE_ALIASES[value ?? ""] ?? "cycle"
}

/**
 * Applies a patch to a query string and returns the new path + query.
 * A null value removes the key. Keys not in the patch are kept, so unrelated
 * params (for example ?cycle= from a notification link) survive.
 */
export function patchUrl(pathname: string, search: string, patch: Record<string, string | null>): string {
  const params = new URLSearchParams(search)
  for (const [key, value] of Object.entries(patch)) {
    if (value == null) params.delete(key)
    else params.set(key, value)
  }
  const qs = params.toString()
  return `${pathname}${qs ? `?${qs}` : ""}`
}
