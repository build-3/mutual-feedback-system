import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/server/supabase-admin"
import { clearEmployeeCache, requireAdmin, requireAdminOrFullTimer, requireAuth } from "@/lib/server/require-admin"
import { checkJoiningDate } from "@/lib/probation-dates"

function normalizeName(name: string) {
  const trimmed = name.trim()
  if (!trimmed) {
    throw new Error("Name is required.")
  }
  if (trimmed.length > 120) {
    throw new Error("Name must be 120 characters or less.")
  }
  return trimmed
}

function normalizeEmail(email: string | null | undefined) {
  const trimmed = email?.trim() || ""
  if (!trimmed) {
    return null
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailPattern.test(trimmed)) {
    throw new Error("Email must be valid.")
  }

  return trimmed.toLowerCase()
}

export async function GET() {
  const auth = await requireAuth()
  if (auth.error) return auth.error

  const supabaseAdmin = getSupabaseAdmin()
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select("id, name, role, email, is_active, created_at")
    .order("role")
    .order("name")

  if (error) {
    return NextResponse.json(
      { error: "We could not load the roster right now." },
      { status: 500 }
    )
  }

  const response = NextResponse.json({ employees: data || [] })
  response.headers.set(
    "Cache-Control",
    "private, max-age=15, stale-while-revalidate=30"
  )
  return response
}

export async function POST(request: Request) {
  const postAuth = await requireAdminOrFullTimer()
  if (postAuth.error) return postAuth.error

  try {
    const body = await request.json()
    const role = body.role

    if (role !== "intern" && role !== "full_timer" && role !== "admin") {
      return NextResponse.json({ error: "Role is invalid." }, { status: 400 })
    }

    // requireAdminOrFullTimer lets full_timers add teammates, but only an
    // actual admin may mint another admin — otherwise a full_timer could
    // POST { role: "admin", email: <account they control> } and grant
    // themselves full admin access (including admin/clear).
    if (role === "admin" && postAuth.employee.role !== "admin") {
      return NextResponse.json(
        { error: "Only admins can grant admin access." },
        { status: 403 }
      )
    }

    // Optional real joining date. When given it starts the probation clock
    // instead of "today". Validated before anything is written, and refused
    // (not coerced) when it is not a real date.
    let joinedOn: string | undefined
    if (body.joinedOn !== undefined && body.joinedOn !== null && body.joinedOn !== "") {
      const checked = checkJoiningDate(body.joinedOn)
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400 })
      }
      joinedOn = checked.date
    }

    const supabaseAdmin = getSupabaseAdmin()

    // The roster is keyed by email everywhere else in the app, so a second row
    // for an address already on it reads as a second person: two probation
    // clocks, two assignment sets, two entries in every picker.
    const email = normalizeEmail(body.email)

    if (email) {
      const { data: clash } = await supabaseAdmin
        .from("employees")
        .select("id, name")
        .ilike("email", email)
        .limit(1)

      if (clash?.[0]) {
        return NextResponse.json(
          { error: `${clash[0].name} is already on the roster with that email.` },
          { status: 409 }
        )
      }
    }

    const { data: newEmployee, error } = await supabaseAdmin
      .from("employees")
      .insert({
        name: normalizeName(body.name),
        role,
        email,
      })
      .select("id")
      .single()

    if (error || !newEmployee) {
      return NextResponse.json(
        { error: error?.message || "We could not add that teammate." },
        { status: 400 }
      )
    }

    if (role === "intern") {
      const { createProbation, notifyReviewerGroup } = await import("@/lib/server/probation")
      const probation = await createProbation(newEmployee.id, joinedOn)

      if (!probation) {
        return NextResponse.json(
          { error: "Employee created but probation tracking failed. Contact admin." },
          { status: 500 }
        )
      }

      notifyReviewerGroup(
        normalizeName(body.name),
        probation.start_date,
        probation.end_date
      ).catch((err) => console.error("[employees] reviewer notification failed:", err))
    }

    return NextResponse.json({ status: "created" }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request is invalid."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function PATCH(request: Request) {
  const patchAuth = await requireAdmin()
  if (patchAuth.error) return patchAuth.error

  try {
    const body = await request.json()
    const { id, role, name, email, is_active } = body

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ) {
      return NextResponse.json({ error: "Employee id is invalid." }, { status: 400 })
    }

    const updates: Record<string, string | boolean | null> = {}

    if (typeof is_active === "boolean") {
      updates.is_active = is_active
    }

    if (role !== undefined) {
      if (role !== "intern" && role !== "full_timer" && role !== "admin") {
        return NextResponse.json({ error: "Role is invalid." }, { status: 400 })
      }
      // Prevent removing the last admin
      if (role !== "admin") {
        const supabaseAdmin = getSupabaseAdmin()
        const { data: admins } = await supabaseAdmin
          .from("employees")
          .select("id")
          .eq("role", "admin")

        const isLastAdmin =
          admins && admins.length === 1 && admins[0].id === id
        if (isLastAdmin) {
          return NextResponse.json(
            { error: "Cannot remove the last admin. Promote someone else first." },
            { status: 400 }
          )
        }
      }
      updates.role = role
    }

    if (name !== undefined) {
      updates.name = normalizeName(name)
    }

    if (email !== undefined) {
      updates.email = normalizeEmail(email)
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "Nothing to update." }, { status: 400 })
    }

    const supabaseAdmin = getSupabaseAdmin()

    const { error } = await supabaseAdmin
      .from("employees")
      .update(updates)
      .eq("id", id)

    if (error) {
      return NextResponse.json(
        { error: "Update failed." },
        { status: 400 }
      )
    }

    // A role or is_active change must apply to the next request, not after
    // the 2-minute employee cache expires.
    clearEmployeeCache()

    return NextResponse.json({ status: "updated" })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request is invalid."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const delAuth = await requireAdmin()
  if (delAuth.error) return delAuth.error

  try {
    const body = await request.json()
    const id = body.id

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ) {
      return NextResponse.json({ error: "Employee id is invalid." }, { status: 400 })
    }

    const supabaseAdmin = getSupabaseAdmin()
    const [submissionReferenceResult, responseReferenceResult] = await Promise.all([
      supabaseAdmin
        .from("feedback_submissions")
        .select("id", { count: "exact", head: true })
        .or(`submitted_by_id.eq.${id},feedback_for_id.eq.${id}`),
      supabaseAdmin
        .from("feedback_responses")
        .select("id", { count: "exact", head: true })
        .eq("responder_id", id),
    ])

    if (submissionReferenceResult.error || responseReferenceResult.error) {
      return NextResponse.json(
        { error: "We could not validate delete safety right now." },
        { status: 500 }
      )
    }

    if ((submissionReferenceResult.count || 0) > 0 || (responseReferenceResult.count || 0) > 0) {
      return NextResponse.json(
        {
          error:
            "This teammate is tied to existing feedback, so we cannot remove them without risking history.",
        },
        { status: 409 }
      )
    }

    const { error } = await supabaseAdmin.from("employees").delete().eq("id", id)

    if (error) {
      return NextResponse.json(
        { error: error.message || "That delete did not stick." },
        { status: 400 }
      )
    }

    clearEmployeeCache()

    return NextResponse.json({ status: "deleted" })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request is invalid."
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
