import { beforeEach, describe, expect, it, vi } from "vitest"

// Every guard must refuse a deactivated (is_active = false) employee. Before
// the fix, requireAuth folded "deactivated" into "no row" and let the person
// read org-wide feedback. All data here is dummy.

let headerEmail: string | null = null
let row: Record<string, unknown> | null = null

vi.mock("next/headers", () => ({
  headers: () => ({ get: (k: string) => (k === "x-verified-email" ? headerEmail : null) }),
  cookies: () => ({ getAll: () => [] }),
}))

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}))

vi.mock("@/lib/server/supabase-admin", () => ({
  hasServerSupabaseConfig: () => true,
  getSupabaseAdmin: () => ({
    from: () => {
      const q: Record<string, unknown> = {}
      q.select = () => q
      q.eq = () => q
      q.single = async () =>
        row ? { data: row, error: null } : { data: null, error: { code: "PGRST116" } }
      return q
    },
  }),
}))

function employee(over: Record<string, unknown>) {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Dummy Person",
    role: "intern",
    email: headerEmail,
    birthday: null,
    is_active: true,
    ...over,
  }
}

async function load() {
  // Fresh module per test: require-admin keeps a per-process employee cache.
  vi.resetModules()
  return import("./require-admin")
}

describe("guards and deactivated employees", () => {
  beforeEach(() => {
    headerEmail = "dummy@build3.org"
    row = null
  })

  it("requireAuth admits an active employee", async () => {
    row = employee({})
    const { requireAuth } = await load()
    const r = await requireAuth()
    expect(r.error).toBeUndefined()
    expect(r.employee?.id).toBe(row.id)
  })

  it("requireAuth still admits a signed-in user with no employee row", async () => {
    const { requireAuth } = await load()
    const r = await requireAuth()
    expect(r.error).toBeUndefined()
    expect(r.employee).toBeNull()
  })

  it("requireAuth refuses a deactivated employee with 403", async () => {
    row = employee({ is_active: false })
    const { requireAuth } = await load()
    const r = await requireAuth()
    expect(r.error?.status).toBe(403)
  })

  it("requireAdmin and requireAdminOrFullTimer refuse a deactivated admin", async () => {
    row = employee({ role: "admin", is_active: false })
    const { requireAdmin, requireAdminOrFullTimer } = await load()
    expect((await requireAdmin()).error?.status).toBe(403)
    expect((await requireAdminOrFullTimer()).error?.status).toBe(403)
  })

  it("requireMod refuses a deactivated moderator but keeps the allowlist as authority", async () => {
    const { MOD_EMAILS } = await load()
    headerEmail = MOD_EMAILS[0]

    row = employee({ is_active: false })
    let mod = await load()
    expect((await mod.requireMod()).error?.status).toBe(403)

    row = null
    mod = await load()
    const ok = await mod.requireMod()
    expect(ok.error).toBeUndefined()
    expect(ok.email).toBe(MOD_EMAILS[0])
  })

  it("clearEmployeeCache makes a deactivation apply to the next request", async () => {
    row = employee({})
    const mod = await load()
    expect((await mod.requireAuth()).error).toBeUndefined()
    row = employee({ is_active: false })
    // Cached as active until the cache is cleared.
    expect((await mod.requireAuth()).error).toBeUndefined()
    mod.clearEmployeeCache()
    expect((await mod.requireAuth()).error?.status).toBe(403)
  })
})
