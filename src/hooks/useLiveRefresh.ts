"use client"

import { useEffect, useRef } from "react"

/**
 * Keeps a page current without a manual reload.
 *
 * Calls `refresh` every `intervalMs` while the tab is visible, and once when the
 * tab becomes visible or gains focus again. Hidden tabs do not poll, so a tab
 * left open in the background costs nothing.
 *
 * The browser never talks to Supabase directly (RLS denies anon access and all
 * reads go through server routes), so a realtime channel is not an option here.
 * Polling the same server routes keeps the existing auth and permission checks.
 */
export function useLiveRefresh(
  refresh: () => void | Promise<void>,
  { intervalMs = 30_000, enabled = true }: { intervalMs?: number; enabled?: boolean } = {}
) {
  const refreshRef = useRef(refresh)
  useEffect(() => {
    refreshRef.current = refresh
  }, [refresh])

  useEffect(() => {
    if (!enabled) return

    let timer: ReturnType<typeof setInterval> | null = null
    // Start the clock at mount: the page just loaded, so a focus event in the
    // first few seconds must not fire a second, identical request.
    let lastRun = Date.now()
    let inFlight = false

    const run = async () => {
      if (inFlight || document.visibilityState !== "visible") return
      inFlight = true
      lastRun = Date.now()
      try {
        await refreshRef.current()
      } finally {
        inFlight = false
      }
    }

    const start = () => {
      if (!timer) timer = setInterval(() => void run(), intervalMs)
    }
    const stop = () => {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
    }

    const onReturn = () => {
      if (document.visibilityState === "visible") {
        // focus and visibilitychange often fire together; run once.
        if (Date.now() - lastRun > 5_000) void run()
        start()
      } else {
        stop()
      }
    }

    window.addEventListener("focus", onReturn)
    document.addEventListener("visibilitychange", onReturn)
    if (document.visibilityState === "visible") start()

    return () => {
      stop()
      window.removeEventListener("focus", onReturn)
      document.removeEventListener("visibilitychange", onReturn)
    }
  }, [intervalMs, enabled])
}
