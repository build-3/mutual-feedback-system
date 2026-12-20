// @vitest-environment jsdom
import "@/test/dom"
import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { LiveIndicator, LiveToast, TopProgressBar } from "./live"

describe("LiveIndicator", () => {
  it("says when the data was last updated", () => {
    render(<LiveIndicator status="live" lastUpdated={Date.now() - 30_000} />)
    expect(screen.getByRole("button").textContent).toContain("live · updated 30s ago")
  })

  it("shows syncing and offline states", () => {
    const { rerender } = render(<LiveIndicator status="syncing" lastUpdated={null} />)
    expect(screen.getByRole("button").textContent).toContain("syncing")
    rerender(<LiveIndicator status="offline" lastUpdated={null} />)
    expect(screen.getByRole("button").textContent).toContain("offline · retrying")
  })

  it("refreshes on click", () => {
    const onRefresh = vi.fn()
    render(<LiveIndicator status="live" lastUpdated={Date.now()} onRefresh={onRefresh} />)
    fireEvent.click(screen.getByRole("button", { name: /live/ }))
    expect(onRefresh).toHaveBeenCalledOnce()
  })
})

describe("TopProgressBar", () => {
  it("renders only while active", () => {
    const { rerender } = render(<TopProgressBar active={false} />)
    expect(screen.queryByRole("progressbar")).toBeNull()
    rerender(<TopProgressBar active />)
    expect(screen.getByRole("progressbar")).toBeTruthy()
  })
})

describe("LiveToast", () => {
  it("shows the message and hides itself after 5s", () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<LiveToast message="2 new notes just landed" onDone={onDone} />)
    expect(screen.getByRole("status").textContent).toContain("2 new notes just landed")
    vi.advanceTimersByTime(5_000)
    expect(onDone).toHaveBeenCalledOnce()
    vi.useRealTimers()
  })
})
