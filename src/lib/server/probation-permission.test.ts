import { describe, expect, it, vi } from "vitest"

// Probation authority needs an active employee record, even for a decider on
// the email allowlist. A deactivated decider reaches mayActOnProbation with
// employeeId = null (requireAuth used to return employee: null for them).

const from = vi.fn(() => {
  const q: Record<string, unknown> = {}
  q.select = () => q
  q.eq = () => q
  q.single = async () => ({ data: { employee_id: "intern-1", sponsor_id: null }, error: null })
  return q
})

vi.mock("@/lib/server/supabase-admin", () => ({
  getSupabaseAdmin: () => ({ from }),
}))

import { mayActOnProbation } from "./probation-permission"

const PROBATION_ID = "33333333-3333-4333-8333-333333333333"

describe("mayActOnProbation", () => {
  it("refuses an allowlisted decider who has no active employee record", async () => {
    from.mockClear()
    expect(await mayActOnProbation({ email: "vc@build3.org", employeeId: null }, PROBATION_ID)).toBe(false)
    expect(from).not.toHaveBeenCalled()
  })

  it("allows an allowlisted decider with an active employee record", async () => {
    expect(await mayActOnProbation({ email: "vc@build3.org", employeeId: "decider-1" }, PROBATION_ID)).toBe(true)
  })

  it("refuses a non-decider who does not sponsor the person", async () => {
    expect(
      await mayActOnProbation({ email: "someone@build3.org", employeeId: "someone-1" }, PROBATION_ID)
    ).toBe(false)
  })
})
