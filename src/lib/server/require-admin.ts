import "server-only"

import { cookies, headers } from "next/headers"
import { createServerClient } from "@supabase/ssr"
import { NextResponse } from "next/server"
import { getSupabaseAdmin, hasServerSupabaseConfig } from "./supabase-admin"
import { isOrgVoice } from "@/lib/feedback-permissions"

// Leadership allowlist for the hidden /mod org-review dashboard. Extends the
// LEVEL1_EMAILS pattern used by the probation routes (adds br@).
export const MOD_EMAILS = ["at@build3.org", "vc@build3.org", "br@build3.org"]

/**
 * Kill switch for /mod, kept as the single place to take the console offline.
 * It was introduced to retire the old spreadsheet-backed dashboard; /mod is
 * now the HR response console for org-level feedback, so it's on.
 *
 * The MOD_EMAILS allowlist is enforced underneath regardless.
 */
export const MOD_DASHBOARD_ENABLED = true

/**
 * Whether a reply speaks as the institution rather than the individual.
 *
 * One rule, three consumers: the /insights timeline, the /mod queue, and the
 * Chat notification. It used to be inlined in the first two and absent from the
 * third, which is how the UI came to render an anonymous "build3 foundation"
 * while the DM announced the responder by name — the leak this centralises away.
 */
export function isOrgVoiceReply({
  feedbackType,
  responderEmail,
  responderId,
  submittedById,
}: {
  feedbackType: string | null | undefined
  responderEmail: string | null | undefined
  /** Omit both ids to skip the self-reply check (callers that cannot know). */
  responderId?: string | null
  submittedById?: string | null
}): boolean {
  // Thin wrapper: resolve the allowlist here so MOD_EMAILS stays server-only,
  // and keep the decision itself in the pure, unit-tested isOrgVoice().
  return isOrgVoice({
    feedbackType,
    isModerator: MOD_EMAILS.includes((responderEmail ?? "").toLowerCase()),
    responderId,
    submittedById,
  })
}

// In-memory employee-by-email cache — avoids a DB round-trip on every request
const employeeByEmailCache = new Map<string, {
  data: { id: string; name: string; role: string; email: string | null; birthday: string | null;  }
  expiresAt: number
}>()
const EMPLOYEE_CACHE_TTL_MS = 120_000 // 2 minutes

function getCachedEmployee(email: string) {
  const cached = employeeByEmailCache.get(email)
  if (cached && Date.now() < cached.expiresAt) return cached.data
  if (cached) employeeByEmailCache.delete(email)
  return null
}

function setCachedEmployee(email: string, data: { id: string; name: string; role: string; email: string | null; birthday: string | null;  }) {
  // Cap cache size
  if (employeeByEmailCache.size > 200) employeeByEmailCache.clear()
  employeeByEmailCache.set(email, { data, expiresAt: Date.now() + EMPLOYEE_CACHE_TTL_MS })
}

/**
 * Drop every cached employee. Call after a role or is_active change, so a
 * demotion or deactivation takes effect on the next request in this process
 * rather than after the 2-minute TTL.
 */
export function clearEmployeeCache() {
  employeeByEmailCache.clear()
}

/**
 * lookupEmployee result for a row with is_active = false. Distinct from null
 * ("no row") so that every guard can refuse a deactivated person. A signed-in
 * @build3.org user with no row at all is still allowed where requireAuth is
 * enough, by design.
 */
export const INACTIVE = "inactive" as const

/**
 * Resolve the authenticated user's email.
 * Uses x-verified-email header set by middleware (skips expensive getUser() call).
 * Falls back to full Supabase auth if header is missing.
 */
async function resolveUserEmail(): Promise<string | null> {
  // Fast path: middleware already verified the user and forwarded the email
  const headerStore = headers()
  const verifiedEmail = headerStore.get("x-verified-email")
  if (verifiedEmail) return verifiedEmail

  // Slow fallback: full Supabase auth check
  const cookieStore = cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        setAll(_cookiesToSet) {
          // Read-only in route handlers — no-op
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  return user?.email ?? null
}

/**
 * Look up employee by email with in-memory caching. Returns INACTIVE for a
 * deactivated row and null when no row exists.
 */
async function lookupEmployee(email: string) {
  const cached = getCachedEmployee(email)
  if (cached) return cached

  const supabaseAdmin = getSupabaseAdmin()
  const { data: employee, error } = await supabaseAdmin
    .from("employees")
    .select("id, name, role, email, birthday, is_active")
    .eq("email", email)
    .single()

  if (error || !employee) return null
  // Deactivated employees keep a valid Google session until it expires —
  // without this check they retain full app (and admin) access. Inactive rows
  // are never cached, so reactivation also takes effect at once.
  if (employee.is_active === false) return INACTIVE

  const normalized = { id: employee.id, name: employee.name, role: employee.role, email: employee.email ?? null, birthday: employee.birthday ?? null }
  setCachedEmployee(email, normalized)
  return normalized
}

/**
 * Verify that the current request is from an authenticated user
 * whose employee record has role === "admin".
 */
export async function requireAdmin(): Promise<
  | { employee: { id: string; name: string; role: string; email: string | null; birthday: string | null;  }; error?: never }
  | { employee?: never; error: NextResponse }
> {
  if (!hasServerSupabaseConfig()) {
    return {
      error: NextResponse.json(
        { error: "Server configuration is incomplete." },
        { status: 503 }
      ),
    }
  }

  const email = await resolveUserEmail()
  if (!email) {
    return {
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    }
  }

  const employee = await lookupEmployee(email)
  if (employee === INACTIVE) {
    return {
      error: NextResponse.json(
        { error: "This account is deactivated." },
        { status: 403 }
      ),
    }
  }

  if (!employee) {
    return {
      error: NextResponse.json(
        { error: "Your account is not linked to an employee record." },
        { status: 403 }
      ),
    }
  }

  if (employee.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      ),
    }
  }

  return { employee }
}

/**
 * Verify that the current request is from an authenticated user
 * whose employee record has role === "admin" or role === "full_timer".
 */
export async function requireAdminOrFullTimer(): Promise<
  | { employee: { id: string; name: string; role: string; email: string | null; birthday: string | null;  }; error?: never }
  | { employee?: never; error: NextResponse }
> {
  if (!hasServerSupabaseConfig()) {
    return {
      error: NextResponse.json(
        { error: "Server configuration is incomplete." },
        { status: 503 }
      ),
    }
  }

  const email = await resolveUserEmail()
  if (!email) {
    return {
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    }
  }

  const employee = await lookupEmployee(email)
  if (employee === INACTIVE) {
    return {
      error: NextResponse.json(
        { error: "This account is deactivated." },
        { status: 403 }
      ),
    }
  }

  if (!employee) {
    return {
      error: NextResponse.json(
        { error: "Your account is not linked to an employee record." },
        { status: 403 }
      ),
    }
  }

  if (employee.role !== "admin" && employee.role !== "full_timer") {
    return {
      error: NextResponse.json(
        { error: "Only admins and full timers can add people." },
        { status: 403 }
      ),
    }
  }

  return { employee }
}

/**
 * Verify the current request is from any authenticated @build3.org user.
 * Returns their employee record if found (or null if no employee record).
 * A deactivated employee (is_active = false) is refused with 403.
 */
export async function requireAuth(): Promise<
  | { user: { email: string }; employee: { id: string; name: string; role: string; email: string | null; birthday: string | null;  } | null; error?: never }
  | { user?: never; employee?: never; error: NextResponse }
> {
  const email = await resolveUserEmail()
  if (!email) {
    return {
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    }
  }

  const employee = await lookupEmployee(email)
  if (employee === INACTIVE) {
    return {
      error: NextResponse.json(
        { error: "This account is deactivated." },
        { status: 403 }
      ),
    }
  }

  return { user: { email }, employee: employee ?? null }
}

/**
 * Verify the current request is from one of the leadership emails allowed to
 * see the hidden /mod org-review dashboard. Does not require an employee record
 * (the allowlist is the sole authority), mirroring the LEVEL1_EMAILS gate.
 */
export async function requireMod(): Promise<
  | { email: string; error?: never }
  | { email?: never; error: NextResponse }
> {
  // Gated here rather than in the route body so every current and future
  // /api/mod/* route is covered. 404 (not 403) so a disabled dashboard is
  // indistinguishable from one that was never built.
  if (!MOD_DASHBOARD_ENABLED) {
    return { error: new NextResponse(null, { status: 404 }) }
  }

  const email = await resolveUserEmail()
  if (!email) {
    return {
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    }
  }

  if (!MOD_EMAILS.includes(email)) {
    return {
      error: NextResponse.json(
        { error: "Not found." },
        { status: 403 }
      ),
    }
  }

  // The allowlist is the authority, so no employee row is needed — but a
  // moderator whose row was deactivated loses the console with everyone else.
  if ((await lookupEmployee(email)) === INACTIVE) {
    return {
      error: NextResponse.json(
        { error: "Not found." },
        { status: 403 }
      ),
    }
  }

  return { email }
}
