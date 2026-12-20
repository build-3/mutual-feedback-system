"use client"

import { useEffect, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"

export type LiveStatus = "live" | "syncing" | "offline"

function agoLabel(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 10) return "just now"
  if (s < 60) return `${s}s ago`
  const m = Math.round(s / 60)
  return m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`
}

/**
 * Small "live · updated 12s ago" chip. The dot pulses while the page is live,
 * spins while a refresh runs, and turns red when the last refresh failed.
 * Clicking it refreshes now.
 */
export function LiveIndicator({
  status,
  lastUpdated,
  onRefresh,
  className = "",
}: {
  status: LiveStatus
  lastUpdated: number | null
  onRefresh?: () => void
  className?: string
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000)
    return () => clearInterval(t)
  }, [])

  const label =
    status === "offline"
      ? "offline · retrying"
      : status === "syncing"
        ? "syncing…"
        : lastUpdated
          ? `live · updated ${agoLabel(now - lastUpdated)}`
          : "live"

  const dotColor = status === "offline" ? "bg-brand-danger" : "bg-brand-sage"

  return (
    <button
      type="button"
      onClick={onRefresh}
      title="refresh now"
      aria-live="polite"
      className={`group inline-flex min-h-[32px] items-center gap-2 rounded-full border border-line bg-white/80 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-muted transition-all hover:border-ink/20 hover:text-ink active:scale-95 ${className}`}
    >
      <span className="relative flex h-2 w-2">
        {status === "live" && (
          <span className={`absolute inline-flex h-full w-full rounded-full ${dotColor} opacity-60 motion-safe:animate-ping`} />
        )}
        {status === "syncing" ? (
          <span className="relative inline-flex h-2 w-2 rounded-full border border-brand-sage border-t-transparent motion-safe:animate-spin" />
        ) : (
          <span className={`relative inline-flex h-2 w-2 rounded-full ${dotColor}`} />
        )}
      </span>
      <span className="tabular-nums">{label}</span>
      <svg
        className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
    </button>
  )
}

/**
 * Thin bar pinned under the navbar while data for a new view is on its way.
 * Used for view changes after the first load, where a full skeleton would
 * throw away scroll position and open panels.
 */
export function TopProgressBar({ active }: { active: boolean }) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="top-progress"
          className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.3, delay: 0.1 } }}
          role="progressbar"
          aria-label="loading"
        >
          <motion.div
            className="h-full w-1/3 rounded-full bg-gradient-to-r from-brand-sky via-brand-sage to-brand-peach"
            initial={{ x: "-100%" }}
            animate={{ x: "300%" }}
            transition={{ duration: 1.1, ease: "easeInOut", repeat: Infinity }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Bottom toast for "new activity arrived" moments. Auto-hides after 5s. */
export function LiveToast({
  message,
  onDone,
}: {
  message: ReactNode | null
  onDone: () => void
}) {
  useEffect(() => {
    if (!message) return
    const t = setTimeout(onDone, 5_000)
    return () => clearTimeout(t)
  }, [message, onDone])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 sm:bottom-6">
      <AnimatePresence>
        {message && (
          <motion.div
            key="live-toast"
            role="status"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-line bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-elevated"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-brand-sage opacity-70 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-sage" />
            </span>
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
