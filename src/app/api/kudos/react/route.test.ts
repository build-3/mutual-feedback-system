import { describe, expect, it, vi } from "vitest"

// The retired Kudos++ callback must never record a boost: it used to trust the
// clicker email in an unauthenticated request body.

const recordBoost = vi.fn()
vi.mock("@/lib/server/kudos", () => ({ recordBoost }))

import { GET, POST } from "./route"

describe("/api/kudos/react", () => {
  it("refuses every POST with 410 and records nothing", async () => {
    const res = await POST()
    expect(res.status).toBe(410)
    expect(recordBoost).not.toHaveBeenCalled()
  })

  it("keeps the GET health check at 200", async () => {
    const res = await GET()
    expect(res.status).toBe(200)
  })
})
