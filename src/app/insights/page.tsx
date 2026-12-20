"use client"

import Link from "next/link"
import dynamic from "next/dynamic"
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { AnimatePresence, motion, type Variants } from "framer-motion"
import Navbar from "@/components/Navbar"
import { LiveIndicator, LiveToast, TopProgressBar, type LiveStatus } from "@/components/ui/live"
import { useLiveRefresh } from "@/hooks/useLiveRefresh"
import {
  SectionHeading,
  EmptyState,
  SegmentedControl,
  CycleStepper,
  buttonClasses,
} from "@/components/ui/brand"
import { DATE_RANGE_LABELS, SCREEN_ACCENTS, type DateRange } from "@/lib/brand"
import { patchUrl, rangeFromParam } from "@/lib/insights-url"
import { cycleFor, cycleFromKey, shiftCycle } from "@/lib/cycles"
import type { Employee, FeedbackResponse } from "@/lib/types"
import { filterSubmissionsByRange } from "@/lib/insights-helpers"
import type { SubmissionWithDetails } from "./types"
import ProfileHeader from "@/components/insights/ProfileHeader"
import ScoreCardRow from "@/components/insights/ScoreCardRow"
import ITPArchetypeBadge from "@/components/insights/ITPArchetypeBadge"
import FeedbackGivenPanel from "@/components/insights/FeedbackGivenPanel"
import SelfReflectionsPanel from "@/components/insights/SelfReflectionsPanel"

const EmployeePicker = dynamic(() => import("@/components/insights/EmployeePicker"), { ssr: false })
const CompetencyRadar = dynamic(() => import("@/components/insights/CompetencyRadar"))
const ContributionChart = dynamic(() => import("@/components/insights/ContributionChart"))
const FeedbackTimeline = dynamic(() => import("@/components/insights/FeedbackTimeline"))
const OrgOverview = dynamic(() => import("@/components/insights/OrgOverview"))
const ProbationSection = dynamic(() => import("@/components/admin/ProbationSection"))

const insightsAccent = SCREEN_ACCENTS.insights

const DATE_RANGES: { key: DateRange; label: string; title?: string }[] = [
  { key: "cycle", label: "this cycle", title: "the current session cycle — 2nd tuesday to 2nd tuesday" },
  { key: "3cycles", label: "3 cycles", title: "the current cycle plus the two before it" },
  { key: "all", label: "all time" },
]

/**
 * Writes view state into the address bar so a reload, a shared link or the
 * back button lands on the same view. "push" adds a history entry (who you are
 * looking at); "replace" does not (range and cycle tweaks).
 */
function writeUrl(patch: Record<string, string | null>, mode: "push" | "replace" = "replace") {
  const next = patchUrl(window.location.pathname, window.location.search, patch)
  if (next === `${window.location.pathname}${window.location.search}`) return
  if (mode === "push") window.history.pushState(null, "", next)
  else window.history.replaceState(null, "", next)
}

const LIVE_REFRESH_MS = 30_000

const viewTransition = { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const }

const staggerParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.02 } },
}

const staggerItem: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: viewTransition },
}

type EmployeeMetrics = {
  employeeId: string
  employeeName: string
  receivedSubmissions: SubmissionWithDetails[]
  givenSubmissions: SubmissionWithDetails[]
  selfSubmissions: SubmissionWithDetails[]
  metrics: Record<string, { key: string; values: number[]; avg: number; count: number }>
  contributionCounts: Record<string, number>
  contributionRaters: Record<string, string[]>
  archetypeCounts: Record<string, number>
  lastFeedbackDate: string | null
  givenFeedbackSummary: { employeeId: string | null; employeeName: string; date: string; submissionId: string }[]
  scoreTimeline: Record<string, { date: string; value: number }[]>
  textFeedbackGrouped: Record<string, string[]>
}

type OrgMetrics = {
  totalEmployees: number
  totalSubmissions: number
  totalInterns: number
  totalFullTimers: number
  avgTrustBattery: number | null
  avgPurposeAlignment: number | null
  avgRecommendRating: number | null
  avgNps: number | null
  contributionDistribution: Record<string, number>
  archetypeDistribution: Record<string, number>
  feedbackByType: Record<string, number>
  employeesWithFeedback: number
  employeesWithoutFeedback: number
  recentActivity: SubmissionWithDetails[]
  tealAvg: { selfManagement: number | null; wholeness: number | null; purpose: number | null }
  npsBreakdown: { promoters: number; passives: number; detractors: number; npsScore: number | null; promoterNames: string[]; passiveNames: string[]; detractorNames: string[] }
  scoreDistributions: Record<string, number[]>
  avgMetricsMap: Record<string, number>
  participationByEmployee: Record<string, number>
  employeeIdsWithFeedback: string[]
  valueStrengthCounts: Record<string, number>
  valueImprovementCounts: Record<string, number>
}

export default function InsightsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas flex items-center justify-center">
          <div className="skeleton h-9 w-32 rounded-full" />
        </div>
      }
    >
      <InsightsContent />
    </Suspense>
  )
}

function SkeletonShell() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="mx-auto max-w-5xl px-3 pt-3 sm:pt-8 sm:px-6 animate-fade-in">
        <div className="flex items-center gap-2 mb-4">
          <div className="skeleton h-4 w-16 rounded-full" />
        </div>
        <div className="skeleton h-10 w-64 rounded-2xl mb-2" />
        <div className="skeleton h-5 w-80 max-w-full rounded-2xl mb-6" />
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-4 mb-5">
          <div className="skeleton h-10 w-32 rounded-full" />
          <div className="skeleton h-10 w-56 rounded-full sm:ml-auto" />
          <div className="skeleton h-10 w-44 rounded-full" />
        </div>
        <div className="space-y-4">
          <div className="skeleton h-40 rounded-3xl" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-20 rounded-2xl" style={{ animationDelay: `${i * 90}ms` }} />)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="skeleton h-64 rounded-3xl" />
            <div className="skeleton h-64 rounded-3xl" />
          </div>
        </div>
        <p className="mt-6 text-center text-sm text-muted motion-safe:animate-pulse">pulling together the latest team signal…</p>
      </div>
    </div>
  )
}

function InsightsContent() {
  const searchParams = useSearchParams()
  const [employees, setEmployees] = useState<Employee[]>([])
  const [enrichedSubmissions, setEnrichedSubmissions] = useState<SubmissionWithDetails[]>([])
  const [responsesByAnswer, setResponsesByAnswer] = useState<Record<string, (FeedbackResponse & { responderName: string })[]>>({})
  const [orgMetricsData, setOrgMetrics] = useState<OrgMetrics | null>(null)
  const [employeeMetricsMap, setEmployeeMetricsMap] = useState<Record<string, EmployeeMetrics>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null)
  const [showOrgOverview, setShowOrgOverview] = useState(true)
  // Server-computed: replies to org feedback publish as the studio for MOD_EMAILS
  // viewers, so the compose box must name that identity instead of theirs.
  const [viewerIsOrgMod, setViewerIsOrgMod] = useState(false)
  // Lands on the current cycle. An all-time landing view averaged every round
  // ever recorded into one number and presented it as the current picture, which
  // is what made the dashboard untrustworthy. Calendar months were no better —
  // sessions land mid-month, so early in a month the window was empty while the
  // last session's feedback sat just outside it, unreachable.
  //
  // A cycle runs 2nd Tuesday → 2nd Tuesday, so "this cycle" always contains the
  // most recent session. It does go empty for the first days after a reset; that
  // is intended, and OrgOverview renders that as a designed state with a way
  // back to the previous cycle rather than a page full of zeros.
  //
  // Seeded from ?range= so a reload keeps the window you were looking at.
  const [dateRange, setDateRange] = useState<DateRange>(() => rangeFromParam(searchParams.get("range")))
  // null = "whatever cycle contains today", re-resolved on each load so a tab
  // left open overnight rolls over instead of silently showing a stale window.
  //
  // Seeded from ?cycle= so a deep link can point at the window its content is
  // actually in. Reply notifications link here, and the thread they announce is
  // usually in an earlier cycle than the one containing the day you read the
  // message — landing on "this cycle" showed "nothing in this cycle yet" for a
  // thread that plainly exists. Validated through cycleFromKey so a junk param
  // falls back to today rather than producing an empty window.
  const [cycleKey, setCycleKey] = useState<string | null>(
    () => (searchParams.get("cycle") && cycleFromKey(searchParams.get("cycle")!)?.key) || null
  )
  // What the server actually scoped to — the source of truth for every label.
  const [resolvedCycleKey, setResolvedCycleKey] = useState<string | null>(null)
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string; email?: string | null } | null>(null)
  const initialLoadDone = useRef(false)

  // Live-update bookkeeping. Every request gets a sequence number so a slow
  // response for an old cycle can never overwrite the cycle on screen.
  const requestSeq = useRef(0)
  const lastPayloadText = useRef<string | null>(null)
  const knownSubmissionIds = useRef<Set<string> | null>(null)
  const [liveStatus, setLiveStatus] = useState<LiveStatus>("live")
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const clearToast = useCallback(() => setToast(null), [])

  /**
   * silent: background refresh. It keeps the current view on screen, never
   * shows the error page, and skips all state updates when nothing changed,
   * so charts do not re-animate every 30 seconds.
   */
  const loadDashboard = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    const seq = ++requestSeq.current
    if (silent) {
      setLiveStatus("syncing")
    } else {
      setLoading(true)
      setLoadError(null)
    }
    try {
      // Send a concrete cycle key rather than letting the server resolve "now".
      // The route is cached for 30s with a 60s stale-while-revalidate tail, so a
      // bare ?range=cycle could serve the *previous* cycle's numbers under a
      // "this cycle" label for up to 90s after a reset. Keying the URL on the
      // cycle makes the cache entry change the instant the cycle rolls.
      const resolvedCycle = cycleKey ?? cycleFor().key
      // Background refreshes skip the browser cache: the route allows a 30s
      // private cache, which would otherwise hand the poll back its own
      // previous answer and make "live" a lie.
      const res = await fetch(
        `/api/insights/data?range=${dateRange}&cycle=${resolvedCycle}`,
        silent ? { cache: "no-store" } : undefined
      )
      const text = await res.text()
      if (seq !== requestSeq.current) return
      let payload: Record<string, unknown> = {}
      try { payload = JSON.parse(text) } catch { /* handled by res.ok below */ }
      if (!res.ok) throw new Error((payload.error as string) || "we could not load the latest insight data.")

      setLastUpdated(Date.now())
      setLiveStatus("live")
      if (text === lastPayloadText.current) return
      lastPayloadText.current = text

      const submissions = (payload.submissions || []) as SubmissionWithDetails[]
      const ids = new Set(submissions.map((s) => s.submission.id))
      if (silent && knownSubmissionIds.current) {
        const known = knownSubmissionIds.current
        let added = 0
        ids.forEach((id) => { if (!known.has(id)) added++ })
        if (added > 0) setToast(added === 1 ? "1 new note just landed" : `${added} new notes just landed`)
      }
      knownSubmissionIds.current = ids

      setEmployees((payload.employees || []) as Employee[])
      setEnrichedSubmissions(submissions)
      setResponsesByAnswer((payload.responsesByAnswer || {}) as Record<string, (FeedbackResponse & { responderName: string })[]>)
      setOrgMetrics((payload.orgMetrics || null) as OrgMetrics | null)
      setEmployeeMetricsMap((payload.employeeMetrics || {}) as Record<string, EmployeeMetrics>)
      // Adopt the server's resolved values rather than trusting local state, so
      // a legacy ?range=month request renders as "this cycle" instead of
      // mislabelling cycle data as a month.
      if (payload.range) setDateRange(payload.range as DateRange)
      if (payload.cycleKey) setResolvedCycleKey(payload.cycleKey as string)
      setViewerIsOrgMod(payload.viewerIsOrgMod === true)
    } catch (error) {
      if (seq !== requestSeq.current) return
      console.error(error)
      if (silent) {
        // Keep showing the last good data; the indicator says we are offline
        // and the next tick retries.
        setLiveStatus("offline")
        return
      }
      setLoadError(error instanceof Error ? error.message : "we could not load the latest insight data.")
    } finally {
      // Only the newest request may end the loading state. A silent refresh
      // that superseded a view change carries the same params, so it may.
      if (seq === requestSeq.current) {
        setLoading(false)
        initialLoadDone.current = true
      }
    }
  }, [dateRange, cycleKey])

  // A saved reply refreshes in the background: the thread stays open and
  // nothing dims.
  const handleResponseSaved = useCallback(() => {
    void loadDashboard({ silent: true })
  }, [loadDashboard])

  const refreshNow = useCallback(() => {
    void loadDashboard({ silent: true })
  }, [loadDashboard])

  useEffect(() => { void loadDashboard() }, [loadDashboard])

  // Live updates: new feedback, replies and score changes appear without a reload.
  useLiveRefresh(refreshNow, { intervalMs: LIVE_REFRESH_MS })

  // Keep range and cycle in the address bar so a reload keeps the window.
  useEffect(() => {
    writeUrl({ range: dateRange === "cycle" ? null : dateRange, cycle: cycleKey })
  }, [dateRange, cycleKey])

  const [meChecked, setMeChecked] = useState(false)
  useEffect(() => {
    fetch("/api/me").then(r => r.json()).then(data => {
      if (data?.employee?.id && data?.employee?.name)
        setCurrentUser({ id: data.employee.id, name: data.employee.name, email: data.employee.email ?? null })
    }).catch(() => {}).finally(() => setMeChecked(true))
  }, [])

  const [viewResolved, setViewResolved] = useState(false)
  const autoSelectedRef = useRef(false)
  useEffect(() => {
    if (autoSelectedRef.current) return
    if (employees.length === 0) return
    const employeeParam = searchParams.get("employee")
    if (employeeParam) {
      const exists = employees.some(e => e.id === employeeParam)
      if (exists) { autoSelectedRef.current = true; setSelectedEmployeeId(employeeParam); setShowOrgOverview(false) }
      setViewResolved(true)
      return
    }
    // An explicit org view survives a reload instead of falling back to "me".
    if (searchParams.get("view") === "org") {
      autoSelectedRef.current = true
      setViewResolved(true)
      return
    }
    if (!meChecked) return
    if (currentUser) {
      const exists = employees.some(e => e.id === currentUser.id)
      if (exists) {
        autoSelectedRef.current = true
        setSelectedEmployeeId(currentUser.id)
        setShowOrgOverview(false)
        // Record the default in the URL too, so the address bar always names
        // whoever is on screen.
        writeUrl({ employee: currentUser.id, view: null })
      }
    }
    setViewResolved(true)
  }, [searchParams, employees, currentUser, meChecked])

  // Back / forward: the URL changed under us, so follow it. Our own pushes
  // land here too and set the same values, which React ignores.
  const employeeParam = searchParams.get("employee")
  const viewParam = searchParams.get("view")
  useEffect(() => {
    if (!viewResolved) return
    if (employeeParam && employees.some(e => e.id === employeeParam)) {
      setSelectedEmployeeId(employeeParam)
      setShowOrgOverview(false)
    } else if (viewParam === "org") {
      setSelectedEmployeeId(null)
      setShowOrgOverview(true)
    }
  }, [employeeParam, viewParam, employees, viewResolved])

  const selectEmployee = useCallback((id: string | null) => {
    setSelectedEmployeeId(id)
    setShowOrgOverview(false)
    writeUrl({ employee: id, view: null }, "push")
  }, [])

  const showOrg = useCallback(() => {
    setShowOrgOverview(true)
    setSelectedEmployeeId(null)
    writeUrl({ employee: null, view: "org" }, "push")
  }, [])

  const filteredSubmissions = useMemo(
    () => filterSubmissionsByRange(enrichedSubmissions, dateRange, resolvedCycleKey),
    [enrichedSubmissions, dateRange, resolvedCycleKey]
  )

  // The window every label describes. Prefers the pending selection over the
  // server-confirmed one so stepping feels immediate; data catches up on the
  // next fetch. Falls back to today's cycle before anything is chosen.
  const activeCycle = useMemo(
    () =>
      (cycleKey ? cycleFromKey(cycleKey) : null) ??
      (resolvedCycleKey ? cycleFromKey(resolvedCycleKey) : null) ??
      cycleFor(),
    [cycleKey, resolvedCycleKey]
  )

  const isCurrentCycle = activeCycle.key === cycleFor().key

  // Functional updates, deliberately: reading activeCycle here would capture a
  // value that only changes after the fetch resolves, so three quick clicks on ‹
  // would all compute the same target and move a single cycle.
  const stepCycle = useCallback((delta: number) => {
    setDateRange("cycle")
    setCycleKey((prev) => {
      const from = (prev ? cycleFromKey(prev) : null) ?? cycleFor()
      const next = shiftCycle(from, delta)
      // Never step past the live cycle.
      return next.startMs > cycleFor().startMs ? from.key : next.key
    })
  }, [])

  const goToPrevCycle = useCallback(() => stepCycle(-1), [stepCycle])
  const goToNextCycle = useCallback(() => stepCycle(1), [stepCycle])

  const build3Submissions = useMemo(
    () => filteredSubmissions.filter((s) => s.submission.feedback_type === "build3"),
    [filteredSubmissions]
  )

  const selectedEmployeeBuild3Submissions = useMemo(
    () => build3Submissions.filter((s) => s.submission.submitted_by_id === selectedEmployeeId),
    [build3Submissions, selectedEmployeeId]
  )

  // Get pre-computed employee metrics, filtered by date range
  const employeeInsights = useMemo(() => {
    if (!selectedEmployeeId || !employeeMetricsMap[selectedEmployeeId]) {
      return {
        employee: employees.find(e => e.id === selectedEmployeeId) || null,
        receivedSubmissions: [] as SubmissionWithDetails[],
        givenSubmissions: [] as SubmissionWithDetails[],
        selfSubmissions: [] as SubmissionWithDetails[],
        metrics: {} as Record<string, any>,
        contributionCounts: {} as Record<string, number>,
        contributionRaters: {} as Record<string, string[]>,
        archetypeCounts: {} as Record<string, number>,
        lastFeedbackDate: null as string | null,
        givenFeedbackSummary: [] as any[],
        scoreTimeline: {} as Record<string, any>,
        textFeedbackGrouped: {} as Record<string, string[]>,
      }
    }
    const precomputed = employeeMetricsMap[selectedEmployeeId]
    const filterFn = (s: SubmissionWithDetails) => dateRange === "all" ? true : (
      filteredSubmissions.some((fs) => fs.submission.id === s.submission.id)
    )
    return {
      employee: employees.find(e => e.id === selectedEmployeeId) || null,
      receivedSubmissions: precomputed.receivedSubmissions.filter(filterFn),
      givenSubmissions: precomputed.givenSubmissions.filter(filterFn),
      selfSubmissions: precomputed.selfSubmissions.filter(filterFn),
      metrics: precomputed.metrics,
      contributionCounts: precomputed.contributionCounts,
      contributionRaters: precomputed.contributionRaters,
      archetypeCounts: precomputed.archetypeCounts,
      lastFeedbackDate: precomputed.lastFeedbackDate,
      givenFeedbackSummary: precomputed.givenFeedbackSummary,
      scoreTimeline: precomputed.scoreTimeline,
      textFeedbackGrouped: precomputed.textFeedbackGrouped,
    }
  }, [selectedEmployeeId, employeeMetricsMap, employees, dateRange, filteredSubmissions])

  const viewReady = viewResolved || employees.length === 0

  // Show skeleton shell on initial load instead of blank page
  if (!initialLoadDone.current && loading) return <SkeletonShell />

  // Only gate on view-resolution (auto-select) before the FIRST load completes.
  // `loading` alone must never land here again after that — every later
  // reload (e.g. a reply save re-fetching the dashboard) would otherwise
  // blank the whole page and unmount scroll/expand/filter state right back
  // into the bug this was meant to fix.
  // Same skeleton, so the page does not flash from shell to spinner and back.
  if (!initialLoadDone.current && !viewReady) return <SkeletonShell />

  if (loadError) {
    return (
      <div className="min-h-screen bg-canvas px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <EmptyState
            accent={insightsAccent}
            title="we hit a snag loading insights"
            description={loadError}
            action={
              <button
                type="button"
                onClick={() => void loadDashboard()}
                {...buttonClasses({ accent: insightsAccent, variant: "solid", size: "sm" })}
              >
                try again
              </button>
            }
          />
        </div>
      </div>
    )
  }

  const usePrecomputedOrg = orgMetricsData ?? {
    totalEmployees: employees.length,
    totalSubmissions: 0,
    totalInterns: 0, totalFullTimers: 0,
    avgTrustBattery: null, avgPurposeAlignment: null, avgRecommendRating: null, avgNps: null,
    contributionDistribution: {}, archetypeDistribution: {},
    feedbackByType: {},
    employeesWithFeedback: 0, employeesWithoutFeedback: employees.length,
    recentActivity: [],
    tealAvg: { selfManagement: null, wholeness: null, purpose: null },
    npsBreakdown: { promoters: 0, passives: 0, detractors: 0, npsScore: null, promoterNames: [], passiveNames: [], detractorNames: [] },
    scoreDistributions: {}, avgMetricsMap: {}, participationByEmployee: {},
    employeeIdsWithFeedback: [],
    valueStrengthCounts: {}, valueImprovementCounts: {},
  }

  const insights = employeeInsights

  const hasDetailedData =
    Object.keys(insights.metrics).length > 0 ||
    Object.keys(insights.contributionCounts).length > 0 ||
    Object.keys(insights.archetypeCounts).length > 0

  // A view change after the first load (new cycle, new range). The old view
  // stays on screen, dimmed, with a progress bar, so scroll and open panels
  // survive and the user still sees that something is happening.
  const switching = loading && initialLoadDone.current
  const viewKey = showOrgOverview ? "org" : selectedEmployeeId ?? "none"

  return (
    <div className="min-h-screen bg-canvas page-enter">
      <TopProgressBar active={switching} />
      <LiveToast message={toast} onDone={clearToast} />
      <Navbar />
      <div className="mx-auto max-w-5xl px-3 pt-3 sm:pt-8 sm:px-6">
        <SectionHeading
          accent="sky"
          eyebrow="insights"
          title="clear signal"
          description={
            dateRange === "all"
              ? `${employees.length} teammates, ${usePrecomputedOrg.totalSubmissions} submissions all time.`
              : `${employees.length} teammates, ${usePrecomputedOrg.totalSubmissions} submissions in ${DATE_RANGE_LABELS[dateRange]} (${activeCycle.label}).`
          }
          action={
            <LiveIndicator
              status={switching ? "syncing" : liveStatus}
              lastUpdated={lastUpdated}
              onRefresh={refreshNow}
              className="self-start sm:self-end"
            />
          }
        />
        <div className="mt-5 sm:mt-6 space-y-3 sm:space-y-0 sm:flex sm:flex-wrap sm:items-center sm:gap-3 border-b border-line pb-4">
          <div className="flex items-center justify-between gap-2 sm:contents">
            <button
              type="button"
              onClick={showOrg}
              className={`flex min-h-[40px] items-center rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
                showOrgOverview ? "border-ink bg-ink text-white" : "border-line bg-white text-muted hover:border-ink/20"
              }`}
            >
              org overview
            </button>
            <div className="hidden sm:block h-5 w-px bg-line" />
            <SegmentedControl
              ariaLabel="date range"
              className="sm:ml-auto"
              options={DATE_RANGES}
              value={dateRange}
              onChange={key => {
                setDateRange(key)
                // Picking a range pill always snaps back to the live cycle;
                // stepping is an explicit action.
                setCycleKey(null)
              }}
            />
          </div>
          {/* Stepping only makes sense for a single-cycle window. */}
          {dateRange === "cycle" && (
            <CycleStepper
              label={activeCycle.label}
              onPrev={goToPrevCycle}
              onNext={goToNextCycle}
              nextDisabled={isCurrentCycle}
            />
          )}
          <div className="sm:contents">
            <EmployeePicker
              employees={employees}
              selectedId={showOrgOverview ? null : selectedEmployeeId}
              onSelect={selectEmployee}
              employeesWithFeedback={new Set(usePrecomputedOrg.employeeIdsWithFeedback)}
            />
          </div>
        </div>

        {/* The empty-window banner that used to live here is gone. An empty
            cycle is a first-class state now, owned by OrgOverview, so one
            component tells the whole story instead of a banner plus five
            sections independently vanishing. */}
      </div>
      <div
        aria-busy={switching}
        className={`mx-auto max-w-5xl px-3 py-3 sm:px-6 sm:py-5 pb-20 transition-opacity duration-300 ${switching ? "opacity-60" : "opacity-100"}`}
      >
        <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={viewKey}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: viewTransition }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
        >
        {showOrgOverview ? (
          <OrgOverview
            orgMetrics={usePrecomputedOrg as any}
            build3Submissions={build3Submissions}
            employees={employees}
            responsesByAnswer={responsesByAnswer}
            currentUser={currentUser}
            onResponseSaved={handleResponseSaved}
            cycleLabel={dateRange === "all" ? null : activeCycle.label}
            onViewPreviousCycle={goToPrevCycle}
          />
        ) : insights.employee ? (
          <motion.div
            className="space-y-3 sm:space-y-4"
            variants={staggerParent}
            initial="hidden"
            animate="show"
          >
            <motion.div variants={staggerItem}>
              <ProfileHeader
                employee={insights.employee}
                receivedCount={insights.receivedSubmissions.length}
                givenCount={insights.givenSubmissions.length}
                selfCount={insights.selfSubmissions.length}
                lastFeedbackDate={insights.lastFeedbackDate}
              />
            </motion.div>
            <motion.div variants={staggerItem}>
              <ScoreCardRow metrics={insights.metrics as any} orgAvgMetrics={usePrecomputedOrg.avgMetricsMap} />
            </motion.div>
            {hasDetailedData && (
              <>
                <motion.div variants={staggerItem} className="grid gap-3 sm:gap-4 lg:grid-cols-2">
                  <CompetencyRadar metrics={insights.metrics as any} orgAvgMetrics={usePrecomputedOrg.avgMetricsMap} />
                  <ContributionChart contributionCounts={insights.contributionCounts} contributionRaters={insights.contributionRaters} />
                </motion.div>
                <motion.div variants={staggerItem}>
                  <ITPArchetypeBadge archetypeCounts={insights.archetypeCounts} />
                </motion.div>
              </>
            )}
            {insights.receivedSubmissions.length === 0 && insights.selfSubmissions.length === 0 && (
              <EmptyState
                accent={insightsAccent}
                title="nothing in this cycle yet"
                description={
                  <>{insights.employee.name} has not received peer notes or logged a self reflection
                    {dateRange === "all" ? "" : ` in ${activeCycle.label}`}. You can change that from{" "}
                    <Link href="/feedback" className="font-semibold text-ink underline decoration-brand-sky decoration-2 underline-offset-4">the feedback form</Link>.
                  </>
                }
                action={
                  dateRange === "cycle" ? (
                    <button
                      type="button"
                      onClick={goToPrevCycle}
                      {...buttonClasses({ accent: insightsAccent, variant: "outline", size: "sm" })}
                    >
                      look at the previous cycle
                    </button>
                  ) : undefined
                }
              />
            )}
            {insights.receivedSubmissions.length > 0 && (
              <motion.div variants={staggerItem}>
                <FeedbackTimeline submissions={insights.receivedSubmissions} title="feedback received" responsesByAnswer={responsesByAnswer} currentUser={currentUser} onResponseSaved={handleResponseSaved} />
              </motion.div>
            )}
            <motion.div variants={staggerItem}>
              <FeedbackGivenPanel givenFeedbackSummary={insights.givenFeedbackSummary} totalTeamSize={employees.length} />
            </motion.div>
            <motion.div variants={staggerItem}>
              <SelfReflectionsPanel submissions={insights.selfSubmissions} />
            </motion.div>
            {selectedEmployeeBuild3Submissions.length > 0 && (
              <motion.div variants={staggerItem}>
                <FeedbackTimeline submissions={selectedEmployeeBuild3Submissions} title="their notes about build3" responsesByAnswer={responsesByAnswer} currentUser={currentUser} onResponseSaved={handleResponseSaved} viewerIsOrgMod={viewerIsOrgMod} />
              </motion.div>
            )}
          </motion.div>
        ) : (
          <EmptyState
            accent={insightsAccent}
            title="pick a teammate above"
            description="Select someone from the dropdown, or stay on org overview for the broad picture."
          />
        )}
        </motion.div>
        </AnimatePresence>
      </div>
      {!showOrgOverview && insights.employee?.role === "intern" && (
        <div className="mx-auto max-w-5xl px-3 pb-20 sm:px-6 sm:pb-5">
          <div className="border-t border-line pt-8 mt-4">
            <ProbationSection key={insights.employee.id} employeeId={insights.employee.id} />
          </div>
        </div>
      )}
    </div>
  )
}
