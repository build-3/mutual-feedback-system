import { beforeEach, describe, expect, it, vi } from "vitest"

// Probation authority needs an active employee record, even for an allowlisted
// decider. requireAuth returns employee: null for a decider email that has no
// roster row; these routes must refuse it. Dummy data only.

let auth: { user: { email: string }; employee: { id: string; role: string } | null }

vi.mock("@/lib/server/require-admin", () => ({ requireAuth: async () => auth }))
vi.mock("@/lib/server/supabase-admin", () => ({
  getSupabaseAdmin: () => {
    throw new Error("must not reach the database")
  },
}))
vi.mock("@/lib/server/probation", () => ({
  getProbationOverview: async () => ({ probations: [], totalActive: 0 }),
  setProbationStartDate: vi.fn(async () => ({ start_date: "2026-11-02" })),
}))

import { GET as listProbations } from "./route"
import { PATCH as setStartDate } from "./start-date/route"
import { GET as listAssignments } from "./assignment/route"

const DECIDER = "vc@build3.org"
const PROBATION_ID = "33333333-3333-4333-8333-333333333333"

describe("probation routes without an employee record", () => {
  beforeEach(() => {
    auth = { user: { email: DECIDER }, employee: null }
  })

  it("list refuses", async () => {
    expect((await listProbations()).status).toBe(403)
  })

  it("start-date refuses before touching data", async () => {
    const req = new Request("https://app.example.test", {
      method: "PATCH",
      body: JSON.stringify({ probationId: PROBATION_ID, startDate: "2026-11-02" }),
    })
    expect((await setStartDate(req)).status).toBe(403)
  })

  it("assignment refuses", async () => {
    expect((await listAssignments()).status).toBe(403)
  })

  it("a decider with an employee record still lists probations", async () => {
    auth = { user: { email: DECIDER }, employee: { id: "decider-1", role: "full_timer" } }
    expect((await listProbations()).status).toBe(200)
  })
})
