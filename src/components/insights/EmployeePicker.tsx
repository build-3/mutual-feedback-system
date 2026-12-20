"use client"

import { useMemo, useRef, useState, useEffect } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Employee } from "@/lib/types"
import { getAvatarColor, getInitials } from "@/lib/insights-helpers"
import { filterAndRankEmployees } from "@/lib/employee-match"
import { getRoleLabel } from "@/lib/brand"

interface Props {
  employees: Employee[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  employeesWithFeedback: Set<string>
}

export default function EmployeePicker({
  employees,
  selectedId,
  onSelect,
  employeesWithFeedback,
}: Props) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", handleClick)
    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("mousedown", handleClick)
      document.removeEventListener("keydown", handleKey)
    }
  }, [open])

  const selected = employees.find((e) => e.id === selectedId)

  // Deactivated teammates are not selectable. The insights payload deliberately
  // carries every employee row, hidden ones included, so historical feedback
  // still resolves to a name — which also made a duplicate or departed row show
  // up here as a pickable person. Filter at the point of choosing instead.
  //
  // A hidden person who is already selected stays listed: an old ?employee=
  // link should keep naming who is on screen rather than going blank.
  const selectable = useMemo(
    () => employees.filter((e) => e.is_active !== false || e.id === selectedId),
    [employees, selectedId]
  )

  // Matches name OR the local part of the email, ranked — "at" finds
  // at@build3.org, "vc" finds vc@build3.org.
  const filtered = useMemo(
    () => filterAndRankEmployees(selectable, search),
    [selectable, search]
  )

  const fullTimers = useMemo(
    () => filtered.filter((e) => e.role !== "intern"),
    [filtered]
  )
  const interns = useMemo(
    () => filtered.filter((e) => e.role === "intern"),
    [filtered]
  )

  return (
    <div className="relative w-full sm:w-auto" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full sm:w-auto items-center gap-2.5 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink shadow-sm transition-all hover:border-ink/20 hover:shadow-md"
      >
        {selected ? (
          <>
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white"
              style={{ backgroundColor: getAvatarColor(selected.name) }}
            >
              {getInitials(selected.name)}
            </span>
            <span>{selected.name}</span>
          </>
        ) : (
          <>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-sky/30 text-[10px]">
              <svg className="h-4 w-4 text-ink/50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </span>
            <span className="text-muted">select a teammate</span>
          </>
        )}
        <svg
          className={`ml-1 h-3.5 w-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <AnimatePresence>
      {open && (
        <motion.div
          key="picker-menu"
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
          transition={{ type: "spring", stiffness: 520, damping: 36 }}
          style={{ transformOrigin: "top left" }}
          className="absolute left-0 right-0 sm:right-auto top-full z-50 mt-2 sm:w-72 rounded-2xl border border-line bg-white py-2 shadow-xl"
        >
          <div className="px-3 pb-2">
            <input
              type="text"
              placeholder="search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm placeholder:text-muted/50 focus:border-ink/20 focus:outline-none"
              autoFocus
            />
          </div>

          <div className="max-h-[50vh] sm:max-h-64 overflow-y-auto">
            {fullTimers.length > 0 && (
              <div>
                <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted/60">
                  full timers
                </div>
                {fullTimers.map((emp) => (
                  <PickerRow
                    key={emp.id}
                    employee={emp}
                    isSelected={emp.id === selectedId}
                    hasFeedback={employeesWithFeedback.has(emp.id)}
                    onSelect={() => {
                      onSelect(emp.id)
                      setOpen(false)
                      setSearch("")
                    }}
                  />
                ))}
              </div>
            )}

            {interns.length > 0 && (
              <div>
                <div className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted/60">
                  interns
                </div>
                {interns.map((emp) => (
                  <PickerRow
                    key={emp.id}
                    employee={emp}
                    isSelected={emp.id === selectedId}
                    hasFeedback={employeesWithFeedback.has(emp.id)}
                    onSelect={() => {
                      onSelect(emp.id)
                      setOpen(false)
                      setSearch("")
                    }}
                  />
                ))}
              </div>
            )}

            {filtered.length === 0 && (
              <div className="px-4 py-4 text-center text-sm text-muted">
                no matches
              </div>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  )
}

function PickerRow({
  employee,
  isSelected,
  hasFeedback,
  onSelect,
}: {
  employee: Employee
  isSelected: boolean
  hasFeedback: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
        isSelected
          ? "bg-brand-sky/10"
          : "hover:bg-black/[0.03]"
      }`}
    >
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
        style={{ backgroundColor: getAvatarColor(employee.name) }}
      >
        {getInitials(employee.name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate text-sm ${isSelected ? "font-bold text-ink" : "font-medium text-ink"}`}>
            {employee.name}
          </span>
          {hasFeedback && (
            <span className="h-1.5 w-1.5 rounded-full bg-brand-sage" />
          )}
        </div>
        <span className="text-[11px] text-muted">{getRoleLabel(employee.role)}</span>
      </div>
      {isSelected && (
        <svg className="h-4 w-4 text-brand-sky" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
        </svg>
      )}
    </button>
  )
}
