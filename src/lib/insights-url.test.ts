import { describe, expect, it } from "vitest"
import { patchUrl, rangeFromParam } from "./insights-url"

describe("rangeFromParam", () => {
  it("keeps valid ranges", () => {
    expect(rangeFromParam("cycle")).toBe("cycle")
    expect(rangeFromParam("3cycles")).toBe("3cycles")
    expect(rangeFromParam("all")).toBe("all")
  })

  it("maps legacy month ranges to cycles", () => {
    expect(rangeFromParam("month")).toBe("cycle")
    expect(rangeFromParam("3months")).toBe("3cycles")
  })

  it("falls back to the current cycle for a missing or junk value", () => {
    expect(rangeFromParam(null)).toBe("cycle")
    expect(rangeFromParam("")).toBe("cycle")
    expect(rangeFromParam("forever")).toBe("cycle")
  })
})

describe("patchUrl", () => {
  it("selecting a teammate writes employee and clears the org view", () => {
    expect(patchUrl("/insights", "?view=org", { employee: "abc", view: null })).toBe("/insights?employee=abc")
  })

  it("going to org overview clears employee", () => {
    expect(patchUrl("/insights", "?employee=abc", { employee: null, view: "org" })).toBe("/insights?view=org")
  })

  it("keeps params the patch does not name, such as a deep-linked cycle", () => {
    expect(patchUrl("/insights", "?employee=abc&cycle=2026-11-10", { range: "all" })).toBe(
      "/insights?employee=abc&cycle=2026-11-10&range=all"
    )
  })

  it("drops the query string when nothing is left", () => {
    expect(patchUrl("/insights", "?range=all", { range: null, cycle: null })).toBe("/insights")
  })
})
