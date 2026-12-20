// @vitest-environment jsdom
import "@/test/dom"
import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import EmployeePicker from "./EmployeePicker"
import type { Employee } from "@/lib/types"

const emp = (id: string, name: string, role: Employee["role"], extra: Partial<Employee> = {}): Employee =>
  ({ id, name, role, email: `${id}@build3.org`, created_at: "2026-01-01", is_active: true, ...extra }) as Employee

const EMPLOYEES = [
  emp("a", "Asha Rao", "full_timer"),
  emp("b", "Bilal Khan", "intern"),
  emp("c", "Chitra Gone", "full_timer", { is_active: false }),
]

function renderPicker(selectedId: string | null = null, onSelect = vi.fn()) {
  render(<EmployeePicker employees={EMPLOYEES} selectedId={selectedId} onSelect={onSelect} employeesWithFeedback={new Set(["a"])} />)
  return onSelect
}

describe("EmployeePicker", () => {
  it("opens, lists active people by group, and hides deactivated ones", () => {
    renderPicker()
    fireEvent.click(screen.getByRole("button", { name: /select a teammate/ }))
    expect(screen.getByText("full timers")).toBeTruthy()
    expect(screen.getByText("interns")).toBeTruthy()
    expect(screen.getByText("Asha Rao")).toBeTruthy()
    expect(screen.queryByText("Chitra Gone")).toBeNull()
  })

  it("filters by search and selects a person", () => {
    const onSelect = renderPicker()
    fireEvent.click(screen.getByRole("button", { name: /select a teammate/ }))
    fireEvent.change(screen.getByPlaceholderText("search..."), { target: { value: "bil" } })
    expect(screen.queryByText("Asha Rao")).toBeNull()
    fireEvent.click(screen.getByText("Bilal Khan"))
    expect(onSelect).toHaveBeenCalledWith("b")
  })

  it("closes on Escape", () => {
    renderPicker()
    const trigger = screen.getByRole("button", { name: /select a teammate/ })
    fireEvent.click(trigger)
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
    fireEvent.keyDown(document, { key: "Escape" })
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
  })

  it("keeps a deactivated person listed when they are already selected", () => {
    renderPicker("c")
    expect(screen.getByRole("button", { name: /Chitra Gone/ })).toBeTruthy()
  })
})
