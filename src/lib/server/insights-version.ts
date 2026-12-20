import "server-only"

import { createHash } from "crypto"
import { getSupabaseAdmin } from "@/lib/server/supabase-admin"

/**
 * A short fingerprint of everything the insights payload is built from.
 *
 * The live view polls this instead of the full payload: if the fingerprint
 * has not moved, nothing on screen can have changed, and the client skips the
 * heavy request (every submission, answer and reply, paged).
 *
 * Why these signals are enough:
 * - feedback_submissions, feedback_answers and feedback_responses are only
 *   ever inserted or deleted, never updated in place, so row count plus the
 *   newest created_at changes whenever their content does.
 * - employees rows ARE updated (rename, role, deactivate), so they are hashed
 *   in full. The table is small (one row per teammate).
 */
export function fingerprint(parts: unknown[]): string {
  return createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 16)
}

async function tableSignal(table: string): Promise<[number, string | null]> {
  const sb = getSupabaseAdmin()
  const [countRes, latestRes] = await Promise.all([
    sb.from(table).select("id", { count: "exact", head: true }),
    sb.from(table).select("created_at").order("created_at", { ascending: false }).limit(1),
  ])
  if (countRes.error) throw countRes.error
  if (latestRes.error) throw latestRes.error
  const latest = (latestRes.data?.[0] as { created_at?: string } | undefined)?.created_at ?? null
  return [countRes.count ?? 0, latest]
}

export async function getInsightsVersion(range: string, cycleKey: string): Promise<string> {
  const sb = getSupabaseAdmin()
  const [submissions, answers, responses, employeesRes] = await Promise.all([
    tableSignal("feedback_submissions"),
    tableSignal("feedback_answers"),
    tableSignal("feedback_responses"),
    sb.from("employees").select("id, name, role, email, birthday, is_active").order("id"),
  ])
  if (employeesRes.error) throw employeesRes.error
  return fingerprint([range, cycleKey, submissions, answers, responses, employeesRes.data ?? []])
}
