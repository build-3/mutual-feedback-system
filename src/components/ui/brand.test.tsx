// @vitest-environment jsdom
import "@/test/dom"
import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { SegmentedControl } from "./brand"

const OPTIONS = [
  { key: "cycle", label: "this cycle" },
  { key: "all", label: "all time" },
] as const

describe("SegmentedControl", () => {
  it("marks the selected option as pressed", () => {
    render(<SegmentedControl ariaLabel="range" options={[...OPTIONS]} value="all" onChange={() => {}} />)
    expect(screen.getByRole("button", { name: "all time" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: "this cycle" }).getAttribute("aria-pressed")).toBe("false")
  })

  it("calls onChange with the clicked key", () => {
    const onChange = vi.fn()
    render(<SegmentedControl ariaLabel="range" options={[...OPTIONS]} value="cycle" onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: "all time" }))
    expect(onChange).toHaveBeenCalledWith("all")
  })

  it("gives two controls on one page separate sliding pills", () => {
    const { container } = render(
      <>
        <SegmentedControl ariaLabel="a" options={[...OPTIONS]} value="cycle" onChange={() => {}} />
        <SegmentedControl ariaLabel="b" options={[...OPTIONS]} value="cycle" onChange={() => {}} />
      </>
    )
    // One pill per control, rendered inside the selected button only.
    expect(container.querySelectorAll('[aria-pressed="true"] > span[aria-hidden]').length).toBe(2)
  })
})
