import { beforeEach, describe, expect, it, vi } from "vitest"

// A hidden (is_active = false) person must not be able to sign in again: the
// callback used to hand them a fresh 30-day last_signin cookie. Dummy data only.

let existing: { id: string; is_active: boolean } | null = null
const signOut = vi.fn(async () => ({}))
const insert = vi.fn()

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      exchangeCodeForSession: async () => ({ error: null }),
      getUser: async () => ({ data: { user: { email: "dummy@build3.org", user_metadata: { full_name: "Dummy" } } } }),
      signOut,
    },
  }),
}))

vi.mock("@/lib/server/supabase-admin", () => ({
  hasServerSupabaseConfig: () => true,
  getSupabaseAdmin: () => ({
    from: () => {
      const q: Record<string, unknown> = {}
      q.select = () => q
      q.ilike = () => q
      q.order = () => q
      q.limit = async () => ({ data: existing ? [existing] : [], error: null })
      q.insert = (...args: unknown[]) => {
        insert(...args)
        return { select: () => ({ single: async () => ({ data: null, error: null }) }) }
      }
      return q
    },
  }),
}))

vi.mock("@/lib/server/signed-cookie", () => ({ signValue: (v: string) => `${v}.sig` }))

import { GET } from "./route"

const request = () => new Request("https://app.example.test/api/auth/callback?code=dummy-code")

describe("/api/auth/callback", () => {
  beforeEach(() => {
    existing = null
    signOut.mockClear()
    insert.mockClear()
  })

  it("signs out a deactivated employee and sets no last_signin", async () => {
    existing = { id: "emp-1", is_active: false }
    const res = await GET(request())
    expect(res.headers.get("location")).toBe("https://app.example.test/login?error=deactivated")
    expect(res.headers.get("set-cookie") ?? "").not.toContain("last_signin")
    expect(signOut).toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
  })

  it("lets an active employee in with a fresh last_signin", async () => {
    existing = { id: "emp-1", is_active: true }
    const res = await GET(request())
    expect(res.headers.get("location")).toBe("https://app.example.test/feedback")
    expect(res.headers.get("set-cookie") ?? "").toContain("last_signin")
    expect(signOut).not.toHaveBeenCalled()
  })
})
