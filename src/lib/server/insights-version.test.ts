import { describe, expect, it } from "vitest"
import { fingerprint } from "./insights-version"
import { resolveInsightsParams } from "./insights-params"

describe("fingerprint", () => {
  it("is stable for equal inputs", () => {
    expect(fingerprint(["cycle", "2026-12-08", [3, "t"]])).toBe(fingerprint(["cycle", "2026-12-08", [3, "t"]]))
  })

  it("moves when any signal moves", () => {
    const base = fingerprint(["cycle", "2026-12-08", [3, "2026-12-10T00:00:00Z"]])
    expect(fingerprint(["cycle", "2026-12-08", [4, "2026-12-10T00:00:00Z"]])).not.toBe(base)
    expect(fingerprint(["cycle", "2026-12-08", [3, "2026-12-11T00:00:00Z"]])).not.toBe(base)
    expect(fingerprint(["all", "2026-12-08", [3, "2026-12-10T00:00:00Z"]])).not.toBe(base)
  })

  it("is a short hex string", () => {
    expect(fingerprint([])).toMatch(/^[0-9a-f]{16}$/)
  })
})

describe("resolveInsightsParams", () => {
  it("maps legacy and junk ranges", () => {
    expect(resolveInsightsParams(new URLSearchParams("range=month")).range).toBe("cycle")
    expect(resolveInsightsParams(new URLSearchParams("range=3months")).range).toBe("3cycles")
    expect(resolveInsightsParams(new URLSearchParams("range=nope")).range).toBe("cycle")
  })

  it("never returns an unparseable cycle key", () => {
    const { cycleKey } = resolveInsightsParams(new URLSearchParams("cycle=garbage"))
    expect(cycleKey).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
