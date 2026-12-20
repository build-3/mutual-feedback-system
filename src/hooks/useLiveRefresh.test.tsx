// @vitest-environment jsdom
import "@/test/dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderHook } from "@testing-library/react"
import { useLiveRefresh } from "./useLiveRefresh"

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state })
  document.dispatchEvent(new Event("visibilitychange"))
}

describe("useLiveRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setVisibility("visible")
  })
  afterEach(() => vi.useRealTimers())

  it("refreshes on each interval while the tab is visible", async () => {
    const refresh = vi.fn()
    renderHook(() => useLiveRefresh(refresh, { intervalMs: 1_000 }))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it("stops polling while the tab is hidden", async () => {
    const refresh = vi.fn()
    renderHook(() => useLiveRefresh(refresh, { intervalMs: 1_000 }))
    setVisibility("hidden")
    await vi.advanceTimersByTimeAsync(5_000)
    expect(refresh).not.toHaveBeenCalled()
  })

  it("refreshes once when the tab comes back, after the throttle window", async () => {
    const refresh = vi.fn()
    renderHook(() => useLiveRefresh(refresh, { intervalMs: 60_000 }))
    setVisibility("hidden")
    await vi.advanceTimersByTimeAsync(10_000)
    setVisibility("visible")
    window.dispatchEvent(new Event("focus")) // fires together with visibilitychange
    await vi.advanceTimersByTimeAsync(0)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("does not double-fire on a focus right after mount", async () => {
    const refresh = vi.fn()
    renderHook(() => useLiveRefresh(refresh, { intervalMs: 60_000 }))
    window.dispatchEvent(new Event("focus"))
    await vi.advanceTimersByTimeAsync(0)
    expect(refresh).not.toHaveBeenCalled()
  })

  it("does nothing when disabled", async () => {
    const refresh = vi.fn()
    renderHook(() => useLiveRefresh(refresh, { intervalMs: 1_000, enabled: false }))
    await vi.advanceTimersByTimeAsync(5_000)
    expect(refresh).not.toHaveBeenCalled()
  })

  it("skips a tick while the previous refresh is still running", async () => {
    let resolve: () => void = () => {}
    const refresh = vi.fn(() => new Promise<void>((r) => { resolve = r }))
    renderHook(() => useLiveRefresh(refresh, { intervalMs: 1_000 }))
    await vi.advanceTimersByTimeAsync(3_000)
    expect(refresh).toHaveBeenCalledTimes(1)
    resolve()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})
