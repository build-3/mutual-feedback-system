// @vitest-environment jsdom
import "@/test/dom"
import { describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"
import PageLoader, { InlineLoader } from "./PageLoader"

describe("PageLoader", () => {
  it("announces its message as a status and draws the orb", () => {
    const { container } = render(<PageLoader message="loading the leaderboard…" />)
    expect(screen.getByRole("status").textContent).toContain("loading the leaderboard…")
    expect(container.querySelector("canvas.orb-loader")).toBeTruthy()
  })

  it("fills the viewport in full-screen mode", () => {
    render(<PageLoader fullScreen />)
    expect(screen.getByRole("status").className).toContain("min-h-screen")
  })
})

describe("InlineLoader", () => {
  it("renders a small orb beside its message", () => {
    const { container } = render(<InlineLoader message="loading the roster…" size={24} />)
    expect(screen.getByRole("status").textContent).toContain("loading the roster…")
    expect(container.querySelector("canvas")?.getAttribute("width")).toBe("24")
  })
})
