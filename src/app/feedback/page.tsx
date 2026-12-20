"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import dynamic from "next/dynamic"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { createClient } from "@/lib/supabase/client"
import Navbar from "@/components/Navbar"
import KudosCard from "@/components/KudosCard"
import SearchableDropdown from "@/components/SearchableDropdown"
const MatrixRating = dynamic(() => import("@/components/MatrixRating"), { ssr: false })
const NpsScale = dynamic(() => import("@/components/NpsScale"), { ssr: false })
const StarRating = dynamic(() => import("@/components/StarRating"), { ssr: false })
const TrustSlider = dynamic(() => import("@/components/TrustSlider"), { ssr: false })
const LabeledScale = dynamic(() => import("@/components/LabeledScale"), { ssr: false })
const ValuesMultiSelect = dynamic(() => import("@/components/ValuesMultiSelect"), { ssr: false })
import {
  BrandPanel,
  NoticeCard,
  PillarMark,
  SectionHeading,
  StatPill,
  buttonClasses,
  fieldClasses,
} from "@/components/ui/brand"
import { SCREEN_ACCENTS, getFeedbackPathOptions, pathCollectsSelfReview, type FeedbackPath } from "@/lib/brand"
import { VALUES_SEP, VALUES_VERSION_PREFIX, VALUES_WITH_TEXT_KEYS, getAvatarColor, getInitials } from "@/lib/insights-helpers"
import {
  Question,
  getQuestionsForPath,
  validateFollowupDetail,
  requiredDetailLength,
  SELF_REVIEW_KEYS,
} from "@/lib/questions"
import { Employee, FeedbackType } from "@/lib/types"
import VoiceRecorderBar, {
  type VoiceBarState,
  type VoiceRecorderBarHandle,
} from "@/components/VoiceRecorderBar"
import SelfReviewStep, { SelfReviewSidebar } from "@/components/SelfReviewStep"
import BirthdayDialog from "@/components/BirthdayDialog"
import OrbLoader from "@/components/ui/OrbLoader"

type SelfFeedbackAnswer = {
  question_key: string
  question_text: string
  answer_value: string
}

type SelfFeedbackData = {
  answers: SelfFeedbackAnswer[]
}

const VOICE_ENABLED = process.env.NEXT_PUBLIC_VOICE_ENABLED === "true"

const VALID_PATHS = new Set<FeedbackPath>(["intern", "build3", "full_timer", "self", "adhoc"])

type Phase = "identify" | "route" | "questions" | "self_review" | "stage_complete" | "submitting" | "done"

/** Shape stored in window.history state entries so back/forward can restore
 *  (or safely refuse to restore) a form position. `gen` marks which "run" of
 *  the form the entry belongs to; `stagePath`/`stageIdx` pin the entry to a
 *  pipeline stage so back can never resurface a submitted or wiped stage. */
type FormHistoryState = {
  formPhase: Phase
  formQ: number
  stagePath: FeedbackPath | null
  stageIdx: number
  gen: number
}

/** Human-readable labels for stage pills in the stepper */
const STAGE_LABELS: Record<FeedbackPath, string> = {
  self: "self-reflection",
  build3: "build3 feedback",
  full_timer: "full timer review",
  intern: "intern review",
  adhoc: "quick note",
}

const feedbackAccent = SCREEN_ACCENTS.feedback

/** Draft persistence — typed answers survive refreshes and accidental
 *  navigation. Stored in localStorage with a TTL; cleared on submit/reset. */
const DRAFT_KEY = "b3-feedback-draft-v1"
const DRAFT_TTL_MS = 12 * 60 * 60 * 1000

type FeedbackDraft = {
  savedAt: number
  /** Employee id of the account the draft belongs to — a draft written by a
   *  different signed-in user on the same machine must never be restored. */
  userId: string | null
  deepLinkedPath: FeedbackPath | null
  phase: Phase
  currentQ: number
  answers: Record<string, string>
  reviewAnswers: Record<string, string>
  feedbackPath: FeedbackPath | null
  intendedPath: FeedbackPath | null
  stages: FeedbackPath[]
  currentStageIndex: number
  feedbackFor: Employee | null
  selfFeedbackForTarget: SelfFeedbackData | null
}

function readDraft(): FeedbackDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as FeedbackDraft
    if (!draft || typeof draft.savedAt !== "number") return null
    if (Date.now() - draft.savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(DRAFT_KEY)
      return null
    }
    return draft
  } catch {
    return null
  }
}

function clearDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY)
  } catch {
    // storage unavailable — nothing to clear
  }
}

export default function FeedbackPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const pathParam = searchParams.get("path")
  const isKudos = pathParam === "kudos"

  const typedPath = pathParam as FeedbackPath | null
  const deepLinkedPath = !isKudos && typedPath && VALID_PATHS.has(typedPath) ? typedPath : null

  const [phase, setPhase] = useState<Phase>("identify")
  const [submitter, setSubmitter] = useState<Employee | null>(null)
  const [feedbackPath, setFeedbackPath] = useState<FeedbackPath | null>(deepLinkedPath)
  const [currentQ, setCurrentQ] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [feedbackFor, setFeedbackFor] = useState<Employee | null>(null)
  const [hasSelfFeedback, setHasSelfFeedback] = useState<boolean | null>(null)
  const [hasBuild3Feedback, setHasBuild3Feedback] = useState<boolean | null>(null)
  // Multi-stage pipeline: when gates are required, stages lists the full journey
  // e.g. ["self", "build3", "full_timer"]. intendedPath is the user's original pick.
  const [intendedPath, setIntendedPath] = useState<FeedbackPath | null>(null)
  const [stages, setStages] = useState<FeedbackPath[]>([])
  const [currentStageIndex, setCurrentStageIndex] = useState(0)
  const [selfFeedbackForTarget, setSelfFeedbackForTarget] = useState<SelfFeedbackData | null>(null)
  const [reviewAnswers, setReviewAnswers] = useState<Record<string, string>>({})
  const [showBirthdayDialog, setShowBirthdayDialog] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [error, setError] = useState("")
  const [sliderTouched, setSliderTouched] = useState(false)
  // Set when a follow-up minimum blocks progression, so the collapsed field is
  // forced open and the error refers to something visible.
  const [showFollowupMin, setShowFollowupMin] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const submittingRef = useRef(false)
  const timeoutRefs = useRef<NodeJS.Timeout[]>([])
  const mountedRef = useRef(true)
  const skipNextPush = useRef(false)
  const matrixAdvanceTimer = useRef<NodeJS.Timeout | null>(null)

  // Form generation — bumped whenever the form restarts (reset, deep-link
  // change, final submit) so history entries from a previous run can't
  // restore a dead state with wiped answers. Seeded with the mount time so
  // entries written before a page refresh can never match the fresh run
  // (a 0-seed collided with pre-refresh entries and restored empty forms).
  // The mirror ref lets the popstate handler read live values without
  // stale closures.
  const formGen = useRef(Date.now())
  const latestForm = useRef({ phase, currentQ, feedbackPath, currentStageIndex, stages })
  latestForm.current = { phase, currentQ, feedbackPath, currentStageIndex, stages }

  const historyStateFor = useCallback(
    (formPhase: Phase, formQ: number, over?: { stagePath?: FeedbackPath | null; stageIdx?: number }): FormHistoryState => ({
      formPhase,
      formQ,
      stagePath: over?.stagePath !== undefined ? over.stagePath : latestForm.current.feedbackPath,
      stageIdx: over?.stageIdx !== undefined ? over.stageIdx : latestForm.current.currentStageIndex,
      gen: formGen.current,
    }),
    []
  )

  // Reset form when the URL path param changes (e.g. switching between
  // /feedback and /feedback?path=adhoc while the component stays mounted)
  const prevDeepLinkedPath = useRef(deepLinkedPath)
  useEffect(() => {
    if (prevDeepLinkedPath.current === deepLinkedPath) return
    prevDeepLinkedPath.current = deepLinkedPath
    clearDraft()
    setPhase("identify")
    setFeedbackPath(deepLinkedPath)
    setCurrentQ(0)
    setAnswers({})
    setFeedbackFor(null)
    setSelfFeedbackForTarget(null)
    setReviewAnswers({})
    setIntendedPath(null)
    setStages([])
    setCurrentStageIndex(0)
    setError("")
    formGen.current += 1
    window.history.replaceState(historyStateFor("identify", 0, { stagePath: deepLinkedPath, stageIdx: 0 }), "")
  }, [deepLinkedPath, historyStateFor])

  // Check if the current user has completed self-feedback and build3 feedback
  const selfCheckFetchedFor = useRef<string | null>(null)
  useEffect(() => {
    if (!submitter) return
    if (selfCheckFetchedFor.current === submitter.id) return
    selfCheckFetchedFor.current = submitter.id
    setHasSelfFeedback(null)
    setHasBuild3Feedback(null)

    fetch("/api/self-feedback-check")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mountedRef.current) return
        setHasSelfFeedback(data?.hasSelfFeedback ?? false)
      })
      .catch(() => {
        if (mountedRef.current) setHasSelfFeedback(false)
      })

    fetch("/api/build3-feedback-check")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mountedRef.current) return
        setHasBuild3Feedback(data?.hasBuild3Feedback ?? false)
      })
      .catch(() => {
        if (mountedRef.current) setHasBuild3Feedback(false)
      })

    // Fetch active feedback session (for tagging intern/full_timer submissions)
    fetch("/api/session/current")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mountedRef.current) return
        setSessionId(data?.session?.id ?? null)
      })
      .catch(() => {
        if (mountedRef.current) setSessionId(null)
      })
  }, [submitter])

  // Voice recorder state — shared with parent for navigation gating
  const [voiceState, setVoiceState] = useState<VoiceBarState>("idle")
  const voiceBarRef = useRef<VoiceRecorderBarHandle>(null)

  // Reset voice state and slider interaction when question changes
  useEffect(() => {
    setVoiceState("idle")
    setSliderTouched(false)
    setShowFollowupMin(false)
  }, [currentQ])

  // Voice recorder — track which question key the recorder targets
  const voiceQuestionKeyRef = useRef<string>("")
  const voiceAnswersRef = useRef(answers)
  voiceAnswersRef.current = answers
  const handleVoiceTranscript = useCallback(
    (text: string) => {
      const key = voiceQuestionKeyRef.current
      if (!key) return
      const current = voiceAnswersRef.current[key] || ""

      // values_with_text answers must keep the "indices|||text" format —
      // a bare transcript would be parsed as indices and become invisible
      // (then destroyed by the next chip click).
      if (VALUES_WITH_TEXT_KEYS.has(key)) {
        if (current.includes(VALUES_SEP)) {
          const sepIdx = current.indexOf(VALUES_SEP)
          const indices = current.slice(0, sepIdx)
          const existingText = current.slice(sepIdx + VALUES_SEP.length)
          const spacer = existingText && !existingText.endsWith(" ") ? " " : ""
          const updated = `${indices}${VALUES_SEP}${existingText}${spacer}${text}`
          setAnswers((prev) => ({ ...prev, [key]: updated }))
          return
        }
        // No separator yet (nothing picked): store as v2 format with empty
        // indices, folding in any bare text a previous transcript left behind.
        const existingText = current.startsWith(VALUES_VERSION_PREFIX) ? "" : current
        const spacer = existingText && !existingText.endsWith(" ") ? " " : ""
        const updated = `${VALUES_VERSION_PREFIX}${VALUES_SEP}${existingText}${spacer}${text}`
        setAnswers((prev) => ({ ...prev, [key]: updated }))
        return
      }

      const separator = current && !current.endsWith(" ") ? " " : ""
      const updated = current + separator + text
      setAnswers((prev) => ({ ...prev, [key]: updated }))
    },
    []
  )

  const safeTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms)
    timeoutRefs.current.push(id)
    return id
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const pendingTimeouts = timeoutRefs.current
    return () => {
      mountedRef.current = false
      pendingTimeouts.forEach(clearTimeout)
    }
  }, [])

  // Pre-fill the signed-in user as submitter — stay on identify screen for confirmation
  const autoSelectedRef = useRef(false)
  useEffect(() => {
    if (autoSelectedRef.current) return
    autoSelectedRef.current = true

    fetch("/api/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mountedRef.current || !data?.employee) return
        const me: Employee = {
          id: data.employee.id,
          name: data.employee.name,
          role: data.employee.role,
          email: null,
          created_at: "",
          birthday: data.employee.birthday ?? null,
        }
        setSubmitter(me)
        // Draft hygiene: a draft saved under a different account (shared
        // machine) must not leak into this session — wipe it and reset.
        const existingDraft = readDraft()
        if (existingDraft?.userId && existingDraft.userId !== me.id) {
          clearDraft()
          resetFormRef.current?.()
        }
        if (!data.employee.birthday) {
          setShowBirthdayDialog(true)
        }
      })
      .catch(() => {
        // Silently fall back to manual name selection
      })
  }, [])

  // The identify screen used to offer a "pick someone else" dropdown, but the
  // server always attributes submissions to the signed-in session user (see
  // src/app/api/feedback-submit/route.ts) — picking a different name never
  // changed who the feedback was recorded as, it just misled the submitter.
  // If this really isn't your account, the honest fix is to sign out.
  // (Same sign-out call as Navbar.tsx's handleSignOut.)
  const handleWrongAccount = useCallback(async () => {
    try {
      window.localStorage.removeItem(DRAFT_KEY)
    } catch {
      // storage unavailable — nothing to clear
    }
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }, [router])

  const questions: Question[] = useMemo(() => {
    if (!feedbackPath) return []
    return getQuestionsForPath(feedbackPath)
  }, [feedbackPath])

  // Progress: for multi-stage pipelines, compute total questions across all stages.
  // For single-stage, it's just the current path's questions + setup.
  const hasReviewStep = pathCollectsSelfReview(feedbackPath) && selfFeedbackForTarget != null

  // self and build3 feedback aren't about one named person, so there is
  // nothing to pin. intern, full_timer, and adhoc all rate someone specific
  // and are long enough (up to a dozen questions) that the name picked at
  // step 0 is easy to lose track of by the time you're mid-flow. self_review
  // already names the person via SelfReviewSidebar, so this only covers the
  // question phase.
  const recipientPinVisible =
    !!feedbackFor &&
    feedbackPath !== "self" &&
    feedbackPath !== "build3" &&
    phase === "questions"

  /**
   * A trust-battery follow-up that is open and still under its minimum.
   *
   * Drives the red state and disables the advance button. Previously the block
   * was invisible: the button stayed enabled at full opacity, the counter stayed
   * grey, and clicking did nothing with no explanation — a dead button, which is
   * exactly what the follow-up's own comment warned about. The red only appeared
   * after a rejected click, so the first click looked broken.
   *
   * Gated on the follow-up being *visible*: while the slider is untouched the
   * field is collapsed, and disabling the button then would trap the user behind
   * a field they cannot see. That first click is what reveals it.
   */
  const followupBlocking = (() => {
    if (phase !== "questions") return false
    const q = questions[currentQ]
    if (!q || q.type !== "slider_with_followup") return false
    const min = requiredDetailLength(q, Number(answers[q.key]))
    if (min <= 0) return false
    const detailKey = q.followup?.detailKey || `${q.key}_detail`
    const detail = answers[detailKey] ?? ""
    const open = sliderTouched || detail.length > 0 || showFollowupMin
    return open && detail.trim().length < min
  })()
  const adhocSkipped = feedbackPath === "adhoc" ? 1 : 0
  const build3Skipped = 0

  const { progress } = useMemo(() => {
    if (phase === "identify" || phase === "route") {
      // Deep-linked quick notes (?path=adhoc) skip the "route" picker entirely and
      // go identify -> questions directly. Treat identify as step 1 of the same
      // step count the question phase will use below, so the bar advances
      // smoothly instead of jumping from a flat 5% straight to ~33%.
      if (phase === "identify" && feedbackPath === "adhoc") {
        const qCount = questions.length - adhocSkipped
        const total = qCount + 1
        const pct = total > 0 ? Math.round((1 / total) * 100) : 5
        return { progress: Math.max(pct, 5), totalSteps: total, currentStep: 1 }
      }
      return { progress: phase === "identify" ? 5 : 10, totalSteps: 2, currentStep: phase === "identify" ? 1 : 2 }
    }

    const skipForStage = (path: FeedbackPath): number => {
      if (path === "adhoc") return 1
      return 0
    }

    if (stages.length > 1) {
      // Multi-stage: sum questions across all stages
      let total = 0
      let completed = 0
      for (let i = 0; i < stages.length; i++) {
        const stageQs = getQuestionsForPath(stages[i])
        const skip = skipForStage(stages[i])
        const count = stageQs.length - skip
        total += count
        if (i < currentStageIndex) {
          completed += count
        } else if (i === currentStageIndex) {
          completed += Math.min(currentQ + 1, count)
        }
      }
      // Add 1 for the review step if applicable
      if (hasReviewStep) total += 1
      if (phase === "self_review") completed += 0 // counted as part of the stage
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0
      return { progress: Math.max(pct, 5), totalSteps: total, currentStep: completed }
    }

    // Single stage
    // adhoc is only ever reached via deep link (the lane picker never lists it),
    // so it has no separate "route" screen — count the identify screen itself
    // as step 1 here so the bar continues the same sequence it started above
    // instead of jumping straight to a large fraction.
    const isAdhoc = feedbackPath === "adhoc"
    const introSteps = isAdhoc ? 1 : 0
    const qCount = questions.length - adhocSkipped - build3Skipped + (hasReviewStep ? 1 : 0) + introSteps
    const step = (phase === "self_review" ? 1 : currentQ + 1 + (hasReviewStep ? 1 : 0)) + introSteps
    const pct = qCount > 0 ? Math.round((step / qCount) * 100) : 0
    return { progress: Math.max(pct, 5), totalSteps: qCount, currentStep: step }
  }, [phase, stages, currentStageIndex, currentQ, questions.length, adhocSkipped, build3Skipped, hasReviewStep, feedbackPath])
  const pathOptions = getFeedbackPathOptions()

  // State advances immediately — the transition below is a purely visual
  // layer (framer-motion, keyed on phase/question) that can never block or
  // drop input. `direction` only decides which way the step slides.
  const animateTransition = useCallback(
    (forward: boolean, cb: () => void, historyState?: FormHistoryState) => {
      setDirection(forward ? 1 : -1)
      cb()
      if (historyState && !skipNextPush.current) {
        window.history.pushState(historyState, "")
      }
      skipNextPush.current = false
      window.scrollTo({ top: 0, behavior: "instant" })
    },
    []
  )

  // Identifies the currently visible "screen" — framer-motion cross-fades
  // whenever this changes, in whichever direction `animateTransition` last set.
  const stepKey = `${phase}:${feedbackPath ?? "none"}:${currentStageIndex}:${currentQ}`

  const prefersReducedMotion = useReducedMotion()
  // Critically damped (bounce: 0) per the apple-design spring defaults —
  // graceful, non-distracting, no overshoot for a step that isn't gesture-driven.
  const stepTransition = prefersReducedMotion
    ? { duration: 0.15 }
    : { type: "spring" as const, bounce: 0, duration: 0.32 }
  const stepVariants = prefersReducedMotion
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        enter: (dir: 1 | -1) => ({ opacity: 0, y: dir > 0 ? 10 : -10 }),
        center: { opacity: 1, y: 0 },
        exit: (dir: 1 | -1) => ({ opacity: 0, y: dir > 0 ? -8 : 8 }),
      }

  // Browser history integration: back/forward navigates between questions
  const historySeededRef = useRef(false)
  useEffect(() => {
    // Seed the initial entry exactly once — StrictMode re-runs this effect,
    // and a second replaceState would clobber the entry the draft-restore
    // effect below writes (sending the first back-press to "identify").
    if (!historySeededRef.current) {
      historySeededRef.current = true
      window.history.replaceState(historyStateFor("identify", 0), "")
    }

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as Partial<FormHistoryState> | null
      if (!state?.formPhase) return

      const live = latestForm.current
      // Refuse to restore entries from a previous form run (gen mismatch)
      // or from a pipeline stage that has already been completed — their
      // answers were wiped or submitted, so restoring would show empty or
      // wrong-stage questions. Repair the entry to the current screen
      // instead, so back never resurrects a dead state.
      const inStagedFlow = state.formPhase === "questions" || state.formPhase === "self_review"
      const stale =
        state.gen !== formGen.current ||
        // Never step out of the stage_complete celebration — its timer is
        // already committed to advancing; restoring the submitted stage
        // would let the timer wipe anything retyped there.
        live.phase === "stage_complete" ||
        (inStagedFlow && live.stages.length > 0 && state.stageIdx !== live.currentStageIndex) ||
        // Entries written for a different lane (same run, pre-lane-switch)
        // would restore a question index against the wrong question list.
        (inStagedFlow && !!state.stagePath && !!live.feedbackPath && state.stagePath !== live.feedbackPath)
      if (stale) {
        window.history.replaceState(historyStateFor(live.phase, live.currentQ), "")
        return
      }
      skipNextPush.current = true
      animateTransition(false, () => {
        setPhase(state.formPhase as Phase)
        setCurrentQ(state.formQ ?? 0)
        setError("")
      })
    }

    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [animateTransition, historyStateFor])

  // Restore an in-progress draft after refresh/close so typed answers are
  // never lost. Runs once, after the history effect above, so its
  // replaceState wins and back-nav repairs target the restored screen.
  const draftLoadedRef = useRef(false)
  useEffect(() => {
    if (draftLoadedRef.current) return
    draftLoadedRef.current = true
    if (isKudos) return
    const draft = readDraft()
    if (!draft) return
    // A draft from a different deep link belongs to another flow — drop it.
    if ((draft.deepLinkedPath ?? null) !== deepLinkedPath) {
      clearDraft()
      return
    }
    const restorable: Phase[] = ["route", "questions", "self_review"]
    if (!restorable.includes(draft.phase)) return
    if ((draft.phase === "questions" || draft.phase === "self_review") && !draft.feedbackPath) return
    if (draft.phase === "self_review" && (!draft.selfFeedbackForTarget || !draft.feedbackFor)) return

    setPhase(draft.phase)
    setCurrentQ(draft.currentQ ?? 0)
    setAnswers(draft.answers ?? {})
    pendingAnswers.current = { ...(draft.answers ?? {}) }
    setReviewAnswers(draft.reviewAnswers ?? {})
    setFeedbackPath(draft.feedbackPath)
    setIntendedPath(draft.intendedPath ?? null)
    setStages(draft.stages ?? [])
    setCurrentStageIndex(draft.currentStageIndex ?? 0)
    setFeedbackFor(draft.feedbackFor ?? null)
    setSelfFeedbackForTarget(draft.selfFeedbackForTarget ?? null)
    // Restored review answers belong to this target — a same-target refetch
    // must not wipe them.
    lastReviewTargetRef.current = draft.feedbackFor?.id ?? null
    // Rebuild the in-form back stack for the restored run — pre-refresh
    // entries carry a dead generation, so without this the back button
    // would only "repair" in place instead of walking to earlier questions.
    const stageOver = { stagePath: draft.feedbackPath, stageIdx: draft.currentStageIndex ?? 0 }
    const basePhase: Phase = draft.deepLinkedPath ? "identify" : "route"
    window.history.replaceState(historyStateFor(basePhase, 0, stageOver), "")
    if (draft.phase !== "route") {
      window.history.pushState(historyStateFor("questions", 0, stageOver), "")
      const hasReviewEntry = !!draft.selfFeedbackForTarget && pathCollectsSelfReview(draft.feedbackPath)
      if (draft.phase === "self_review") {
        window.history.pushState(historyStateFor("self_review", 0, stageOver), "")
      } else {
        const restoredQ = draft.currentQ ?? 0
        if (hasReviewEntry && restoredQ >= 1) {
          window.history.pushState(historyStateFor("self_review", 0, stageOver), "")
        }
        for (let q = 1; q <= restoredQ; q++) {
          window.history.pushState(historyStateFor("questions", q, stageOver), "")
        }
      }
    }
  }, [isKudos, deepLinkedPath, historyStateFor])

  // Persist the draft on every meaningful change. Transient phases are
  // skipped: identify has nothing worth saving, and stage_complete/
  // submitting/done must not resurrect answers that were already sent.
  useEffect(() => {
    if (!draftLoadedRef.current || isKudos) return
    if (phase !== "route" && phase !== "questions" && phase !== "self_review") return
    const draft: FeedbackDraft = {
      savedAt: Date.now(),
      userId: submitter?.id ?? null,
      deepLinkedPath,
      phase,
      currentQ,
      answers,
      reviewAnswers,
      feedbackPath,
      intendedPath,
      stages,
      currentStageIndex,
      feedbackFor,
      selfFeedbackForTarget,
    }
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    } catch {
      // storage full/unavailable — the form still works, just without drafts
    }
  }, [
    isKudos,
    deepLinkedPath,
    phase,
    currentQ,
    answers,
    reviewAnswers,
    feedbackPath,
    intendedPath,
    stages,
    currentStageIndex,
    feedbackFor,
    selfFeedbackForTarget,
    submitter,
  ])

  // Ref indirection so effects declared above (e.g. the /api/me prefill)
  // can trigger a reset without depending on the callback identity.
  const resetFormRef = useRef<(() => void) | null>(null)

  /** Whether the gate checks (self-feedback, build3-feedback) have finished loading. */
  const gateChecksLoaded = hasSelfFeedback !== null && hasBuild3Feedback !== null

  const resetForm = useCallback(() => {
    clearDraft()
    setCurrentQ(0)
    setAnswers({})
    pendingAnswers.current = {}
    setFeedbackFor(null)
    setSelfFeedbackForTarget(null)
    setReviewAnswers({})
    setIntendedPath(null)
    setStages([])
    setCurrentStageIndex(0)
    setError("")
    formGen.current += 1

    // "Send another one" must restart the SAME flow the user arrived in. For a
    // deep-linked entry (e.g. quick note = ?path=adhoc) the lane picker doesn't
    // even list that option, so jump straight back into a fresh run of it
    // instead of dumping the user on an unrelated picker. Only entries that
    // began at the picker return to the picker.
    const deepGateBlocked =
      deepLinkedPath !== null &&
      deepLinkedPath !== "adhoc" &&
      deepLinkedPath !== "self" &&
      deepLinkedPath !== "build3" &&
      !gateChecksLoaded

    if (deepLinkedPath && !deepGateBlocked) {
      setFeedbackPath(deepLinkedPath)
      window.history.replaceState(
        historyStateFor("identify", 0, { stagePath: deepLinkedPath, stageIdx: 0 }),
        ""
      )
      startPipeline(deepLinkedPath, { fresh: true })
      return
    }

    // No deep link (or gates not ready yet) — return to the appropriate entry.
    const base: Phase = deepLinkedPath ? "identify" : "route"
    setPhase(base)
    setFeedbackPath(deepLinkedPath)
    window.history.replaceState(
      historyStateFor(base, 0, { stagePath: deepLinkedPath, stageIdx: 0 }),
      ""
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkedPath, historyStateFor, gateChecksLoaded])
  resetFormRef.current = resetForm

  /** Build the ordered pipeline of stages for a target path, given gate status.
   *  Only gates that are definitively not completed (false) are included.
   *  Must not be called until gateChecksLoaded is true. */
  function buildStages(targetPath: FeedbackPath): FeedbackPath[] {
    // self, build3, adhoc run standalone — no gating
    if (targetPath === "adhoc" || targetPath === "self" || targetPath === "build3") return [targetPath]
    // intern and full_timer require self + build3 first if missing
    const result: FeedbackPath[] = []
    if (hasSelfFeedback === false) result.push("self")
    if (hasBuild3Feedback === false) result.push("build3")
    result.push(targetPath)
    return result
  }

  /** Start the pipeline for a chosen path — sets up stages and jumps to first question.
   *  For paths that need gates (full_timer, intern), waits for gate checks to load.
   *  `fresh` forces a brand-new run (used by "send another one"), bypassing the
   *  resume/carry-over heuristics that would otherwise reuse stale progress. */
  function startPipeline(targetPath: FeedbackPath, opts?: { fresh?: boolean }) {
    // adhoc, self, and build3 don't need gate checks
    const needsGates = targetPath !== "adhoc" && targetPath !== "self" && targetPath !== "build3"
    if (needsGates && !gateChecksLoaded) return
    const pipeline = buildStages(targetPath)
    const firstStage = pipeline[0]
    const hasGates = pipeline.length > 1

    // Re-entering the same lane (e.g. after pressing back to "pick the lane")
    // resumes the in-progress run instead of wiping everything typed so far.
    // The lane button optimistically sets feedbackPath to the clicked lane, so
    // restore the current stage's path rather than trusting feedbackPath here.
    const resuming =
      !opts?.fresh &&
      stages.length === pipeline.length &&
      stages.every((stage, i) => stage === pipeline[i]) &&
      currentStageIndex < pipeline.length
    if (resuming) {
      const stagePath = stages[currentStageIndex]
      setFeedbackPath(stagePath)
      animateTransition(true, () => {
        setPhase("questions")
      }, historyStateFor("questions", currentQ, { stagePath, stageIdx: currentStageIndex }))
      return
    }

    // Different pipeline, but its first stage is the stage the user was
    // already mid-way through (e.g. they backed out to the lane picker while
    // filling self-reflection inside a gated full-timer run, then clicked
    // "self reflection" directly — or the reverse). Carry the typed answers
    // over instead of wiping them; only a genuinely different first stage
    // starts clean.
    const activeStagePath = stages.length > 0 ? stages[currentStageIndex] ?? null : null
    const carryOver = !opts?.fresh && activeStagePath !== null && pipeline[0] === activeStagePath

    setStages(pipeline)
    setCurrentStageIndex(0)
    setIntendedPath(hasGates ? targetPath : null)
    setFeedbackPath(firstStage)
    if (!carryOver) {
      setFeedbackFor(null)
      setAnswers({})
      pendingAnswers.current = {}
      setSelfFeedbackForTarget(null)
      setReviewAnswers({})
    }

    const startQ = carryOver ? currentQ : 0
    animateTransition(true, () => {
      setCurrentQ(startQ)
      setPhase("questions")
    }, historyStateFor("questions", startQ, { stagePath: firstStage, stageIdx: 0 }))
  }

  function goNext() {
    setError("")

    if (phase === "identify") {
      if (!submitter) {
        setError("we need your name before we can route this.")
        return
      }

      // Check if submitter needs to provide birthday before routing
      if (!submitter.birthday) {
        setShowBirthdayDialog(true)
        return
      }

      if (deepLinkedPath && gateChecksLoaded) {
        startPipeline(deepLinkedPath)
      } else {
        animateTransition(true, () => setPhase("route"), historyStateFor("route", 0))
      }
      return
    }

    if (phase === "route") {
      // Same precedence as the picker's highlight. Backing out of a gated run
      // leaves feedbackPath on the current *stage* (self), so starting from
      // feedbackPath here silently downgraded an intern review to a standalone
      // self-reflection — the chosen lane was dropped without a word.
      const lane = intendedPath ?? feedbackPath
      if (!lane) {
        setError("pick the kind of feedback you want to share.")
        return
      }
      startPipeline(lane)
      return
    }

    if (phase === "self_review") {
      // Validate all agreement radios are filled
      const missing = SELF_REVIEW_KEYS.some((key) => {
        const agreementKey = `review_${key}_agreement`
        const hasAnswer = selfFeedbackForTarget?.answers.find((a) => a.question_key === key)
        return hasAnswer && !reviewAnswers[agreementKey]
      })
      if (missing) {
        setError("share your view on each reflection before moving on.")
        return
      }
      // Continue to the peer path's question index 1
      animateTransition(true, () => {
        setCurrentQ(1)
        setPhase("questions")
      }, historyStateFor("questions", 1))
      return
    }

    if (phase === "questions") {
      // Gate navigation while voice is active
      if (voiceState === "recording") {
        void voiceBarRef.current?.stopAndTranscribe()
        return
      }
      if (voiceState === "transcribing") {
        setError("hang on — still transcribing your voice note.")
        return
      }

      const question = questions[currentQ]
      // No question to validate — can happen if history restores a questions
      // phase after the form was reset. Never crash; just do nothing.
      if (!question) return
      if (!validateAnswer(question)) return

      // Peer-path question 0 (feedback_for): auto-advance from SearchableDropdown
      // handles the self-review fetch. If the user clicks "keep going" instead,
      // skip if a fetch is already in-flight; otherwise trigger it here.
      if (pathCollectsSelfReview(feedbackPath) && currentQ === 0 && feedbackFor) {
        if (fetchingSelfFeedbackRef.current) return
        fetchSelfFeedbackAndAdvance(feedbackFor.id)
        return
      }

      const nextQ = getNextQ(currentQ, answers)
      if (nextQ !== null) {
        animateTransition(true, () => setCurrentQ(nextQ), historyStateFor("questions", nextQ))
      } else {
        void handleSubmit()
      }
    }
  }

  /**
   * Conditional skip logic for feedback paths.
   * - adhoc: skip "what went well" when rating ≤ 3, skip "what could improve" when rating ≥ 4
   * Returns null when there are no more questions (should submit).
   */
  function getNextQ(
    fromQ: number,
    source: Record<string, string>
  ): number | null {
    let next = fromQ + 1

    if (feedbackPath === "adhoc") {
      const rating = Number(source["adhoc_rating"] || 0)
      if (next < questions.length && questions[next]?.key === "adhoc_positive" && rating <= 3) {
        next += 1
      }
      if (next < questions.length && questions[next]?.key === "adhoc_improve" && rating >= 4) {
        next += 1
      }
    }

    return next < questions.length ? next : null
  }

  function goBack() {
    setError("")

    if (phase === "self_review" || phase === "route" || phase === "questions") {
      window.history.back()
      return
    }
  }

  function validateAnswer(question: Question) {
    if (question.type === "employee_search") {
      if (!feedbackFor) {
        setError("choose the person this feedback is about.")
        return false
      }
      if (submitter && feedbackFor.id === submitter.id) {
        setError("use the self reflection path if you want to review yourself.")
        return false
      }
      return true
    }

    if (question.type === "matrix_rating") {
      const items = question.matrixItems || []
      for (const item of items) {
        if (!answers[item.key]) {
          setError("give each item a quick score before you move on.")
          return false
        }
      }
      return true
    }

    if (question.type === "number_input") {
      const rawValue = answers[question.key]
      const numericValue = rawValue ? Number(rawValue) : Number.NaN
      if (!Number.isFinite(numericValue)) {
        setError("add a valid number so we can keep going.")
        return false
      }
      if (
        (question.min !== undefined && numericValue < question.min) ||
        (question.max !== undefined && numericValue > question.max)
      ) {
        setError(`keep this between ${question.min ?? 0} and ${question.max ?? 100}.`)
        return false
      }
      return true
    }

    if (question.type === "labeled_scale") {
      // No default value, so the reviewer has to pick a point. The follow-up is
      // optional by design.
      const picked = Number(answers[question.key])
      if (
        !answers[question.key] ||
        !Number.isInteger(picked) ||
        picked < (question.min ?? 1) ||
        picked > (question.max ?? 10)
      ) {
        setError("pick a point on the scale so we can keep going.")
        return false
      }
      return true
    }

    if (question.type === "slider") {
      // Slider always has a numeric value (defaults to 50), so it's always valid
      return true
    }

    if (question.type === "slider_with_followup") {
      // Slider value is always valid (defaults to 50). The follow-up is only
      // required when the question declares a minDetailLength.
      const detailKey = question.followup?.detailKey || `${question.key}_detail`
      const problem = validateFollowupDetail(
        question,
        answers[detailKey],
        Number(answers[question.key])
      )
      if (problem) {
        setError(problem)
        // Force the follow-up open — it is collapsed until the slider is
        // touched, so otherwise this blocks on a field the user cannot see.
        setShowFollowupMin(true)
        return false
      }
      return true
    }

    if (question.type === "values_with_text") {
      if (question.optional) return true
      let raw = answers[question.key] || ""
      // Strip the v2 prefix that new submissions carry so the indices parse.
      // Without this, a single selection like "v2:0|||" fails parseInt and the
      // validator wrongly reports "no value picked".
      if (raw.startsWith(VALUES_VERSION_PREFIX)) raw = raw.slice(VALUES_VERSION_PREFIX.length)
      const parts = raw.split(VALUES_SEP)
      const indicesPart = parts[0] || ""
      const hasSelection = indicesPart.split(",").some((s) => {
        const n = parseInt(s, 10)
        return Number.isFinite(n) && n >= 0
      })
      if (!hasSelection) {
        setError("select at least one value before moving on.")
        return false
      }
      return true
    }

    const value = answers[question.key]
    if (!value || !value.trim()) {
      setError("add a response so we can keep going.")
      return false
    }

    return true
  }

  async function handleSubmit() {
    if (submittingRef.current) return
    submittingRef.current = true

    // Build payload synchronously
    const answerRows: Array<{
      question_key: string
      question_text: string
      answer_value: string
    }> = []

    for (const question of questions) {
      if (question.type === "employee_search") continue

      if (question.type === "matrix_rating" && question.matrixItems) {
        for (const item of question.matrixItems) {
          const value = answers[item.key]?.trim()
          if (value) {
            answerRows.push({
              question_key: item.key,
              question_text: `${question.text} - ${item.label}`,
              answer_value: value,
            })
          }
        }
      } else if (question.type === "slider_with_followup") {
        // Emit the slider value
        const sliderValue = answers[question.key]?.trim()
        if (sliderValue) {
          answerRows.push({
            question_key: question.key,
            question_text: question.text,
            answer_value: sliderValue,
          })
        }
        // Emit the follow-up detail as a separate answer row
        const detailKey = question.followup?.detailKey || `${question.key}_detail`
        const detailValue = answers[detailKey]?.trim()
        if (detailValue) {
          const num = Number(sliderValue || 50)
          const threshold = question.followup?.threshold ?? 90
          const detailPrompt = num >= threshold
            ? (question.followup?.highPrompt || "follow-up")
            : (question.followup?.lowPrompt || "follow-up")
          answerRows.push({
            question_key: detailKey,
            question_text: detailPrompt,
            answer_value: detailValue,
          })
        }
      } else if (question.type === "labeled_scale") {
        const scoreValue = answers[question.key]?.trim()
        if (scoreValue) {
          answerRows.push({
            question_key: question.key,
            question_text: question.text,
            answer_value: scoreValue,
          })
        }
        // The follow-up is optional: only emit it when something was written.
        const detailKey = question.scale?.detailKey || `${question.key}_detail`
        const detailValue = answers[detailKey]?.trim()
        if (detailValue) {
          answerRows.push({
            question_key: detailKey,
            question_text: question.scale?.detailPrompt || "follow-up",
            answer_value: detailValue,
          })
        }
      } else {
        const value = answers[question.key]?.trim()
        if (value) {
          answerRows.push({
            question_key: question.key,
            question_text: question.text,
            answer_value: value,
          })
        }
      }
    }

    // Inject self-review answers for peer submissions (intern + full_timer)
    if (pathCollectsSelfReview(feedbackPath) && selfFeedbackForTarget) {
      for (const selfAnswer of selfFeedbackForTarget.answers) {
        const agreementKey = `review_${selfAnswer.question_key}_agreement`
        const agreementValue = reviewAnswers[agreementKey]?.trim()

        if (agreementValue) {
          answerRows.push({
            question_key: agreementKey,
            question_text: `Review of self-reflection: ${selfAnswer.question_text} — Agreement`,
            answer_value: agreementValue,
          })
        }
      }

      // Single overall comment for the entire self-review
      const overallComment = reviewAnswers["review_overall_comment"]?.trim()
      if (overallComment) {
        answerRows.push({
          question_key: "review_overall_comment",
          question_text: "Peer review — overall comment on self-reflection",
          answer_value: overallComment,
        })
      }
    }

    // If this was a gate stage in a multi-stage pipeline, show brief celebration then advance
    if (stages.length > 1 && currentStageIndex < stages.length - 1) {
      // Mark the completed gate as done
      if (feedbackPath === "self") setHasSelfFeedback(true)
      if (feedbackPath === "build3") setHasBuild3Feedback(true)

      // Submit in the background so the celebration isn't blocked — but hold
      // the double-submit guard until the request settles, keep the request
      // alive across a refresh, and surface failures: a silently dropped gate
      // stage is unrecoverable data loss.
      const gatePath = feedbackPath
      fetch("/api/feedback-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          feedbackForId: feedbackPath === "build3" || feedbackPath === "self" ? null : feedbackFor?.id || null,
          feedbackType: feedbackPath as FeedbackType,
          answers: answerRows,
          sessionId: (feedbackPath === "intern" || feedbackPath === "full_timer") ? sessionId : null,
        }),
      })
        .then(async (res) => {
          if (res.ok || !mountedRef.current) return
          const payload = await res.json().catch(() => ({}))
          // Re-open the gate so the stage is asked again instead of vanishing.
          if (gatePath === "self") setHasSelfFeedback(false)
          if (gatePath === "build3") setHasBuild3Feedback(false)
          setError(
            payload.error ||
              `your ${gatePath === "self" ? "self-reflection" : "build3 feedback"} did not save — it will be asked again.`
          )
        })
        .catch(() => {
          if (!mountedRef.current) return
          if (gatePath === "self") setHasSelfFeedback(false)
          if (gatePath === "build3") setHasBuild3Feedback(false)
          setError("your last stage did not save. check your connection — it will be asked again.")
        })
        .finally(() => {
          submittingRef.current = false
        })

      // Show stage_complete briefly, then auto-advance. Deliberately NOT
      // written into history — restoring it via back would show a dead
      // celebration screen with no timer and no buttons. Drop the draft now:
      // these answers are submitted, and a refresh during the celebration
      // must not resurrect (and re-submit) them.
      clearDraft()
      const nextIdx = currentStageIndex + 1
      const nextStagePath = stages[nextIdx]
      setPhase("stage_complete")

      safeTimeout(() => {
        if (!mountedRef.current) return
        setCurrentStageIndex(nextIdx)
        setFeedbackPath(nextStagePath)
        setFeedbackFor(null)
        setAnswers({})
        pendingAnswers.current = {}
        setCurrentQ(0)
        if (nextIdx === stages.length - 1) {
          setIntendedPath(null)
        }
        animateTransition(true, () => {
          setPhase("questions")
        }, historyStateFor("questions", 0, { stagePath: nextStagePath, stageIdx: nextIdx }))
      }, 1500)
      return
    }

    // Mark completed feedback type so gates don't re-ask on "send another"
    if (feedbackPath === "self") setHasSelfFeedback(true)
    if (feedbackPath === "build3") setHasBuild3Feedback(true)

    // Normal completion — show success. Bump the form generation so back
    // can't wander into the just-submitted form and resubmit a duplicate.
    // The draft is only cleared once the server confirms the save — if the
    // POST fails, a refresh restores the answers so nothing is lost.
    formGen.current += 1
    setPhase("done")
    window.history.replaceState(historyStateFor("done", 0), "")

    try {
      const res = await fetch("/api/feedback-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedbackForId:
            feedbackPath === "build3" || feedbackPath === "self"
              ? null
              : feedbackFor?.id || null,
          feedbackType: feedbackPath as FeedbackType,
          answers: answerRows,
          sessionId: (feedbackPath === "intern" || feedbackPath === "full_timer") ? sessionId : null,
        }),
      })

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}))
        console.error("Submit failed:", payload.error)
        // Show error on the done screen — don't yank user back to form.
        // Draft is kept so a refresh restores the answers for a retry.
        if (mountedRef.current) {
          setError(payload.error || "your feedback may not have saved. refresh this page to get your answers back and try again.")
        }
      } else {
        clearDraft()
      }
    } catch (submissionError) {
      console.error("Submit error:", submissionError)
      if (mountedRef.current) {
        setError("your feedback did not send. check your connection, then refresh this page to get your answers back and try again.")
      }
    } finally {
      submittingRef.current = false
    }
  }

  // Global Enter key listener — works even when no input is focused
  useEffect(() => {
    function handleGlobalKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Enter") return
      if (phase === "submitting" || phase === "done" || phase === "stage_complete") return
      // Don't intercept if user is typing in a textarea, select, or combobox input (SearchableDropdown)
      const tag = (event.target as HTMLElement)?.tagName
      const el = event.target as HTMLElement
      if (tag === "TEXTAREA" || tag === "SELECT") return
      if (tag === "INPUT" && el.getAttribute("role") === "combobox") return
      const question = phase === "questions" ? questions[currentQ] : null
      if (question && question.type === "long_text") return
      event.preventDefault()
      goNext()
    }
    window.addEventListener("keydown", handleGlobalKeyDown)
    return () => window.removeEventListener("keydown", handleGlobalKeyDown)
  })

  // Pending answers ref so goNext() can validate against the latest value
  // even before React flushes the state update.
  const pendingAnswers = useRef<Record<string, string>>({})

  function setAnswer(key: string, value: string) {
    pendingAnswers.current[key] = value
    setAnswers((previous) => {
      const next = { ...previous, [key]: value }
      pendingAnswers.current = next
      return next
    })
    setError("")
  }

  /** Set the answer and auto-advance after a short visual delay (like Typeform). */
  function setAnswerAndAdvance(key: string, value: string) {
    setAnswer(key, value)
    safeTimeout(() => {
      if (!mountedRef.current) return
      goNextWithAnswers()
    }, 200)
  }

  /**
   * Like goNext, but reads from pendingAnswers ref instead of `answers` state
   * so it works even when called right after setAnswer (before React flushes).
   */
  function goNextWithAnswers() {
    setError("")

    if (phase === "questions") {
      // Gate navigation while voice is active
      if (voiceState === "recording" || voiceState === "transcribing") return

      const question = questions[currentQ]
      if (!question) return
      if (!validateAnswerFromRef(question)) return

      const nextQ = getNextQ(currentQ, pendingAnswers.current)
      if (nextQ !== null) {
        animateTransition(true, () => setCurrentQ(nextQ), historyStateFor("questions", nextQ))
      } else {
        void handleSubmit()
      }
    }
  }

  /** Validate using pendingAnswers ref for immediate reads. */
  function validateAnswerFromRef(question: Question) {
    if (question.type === "employee_search") {
      return !!feedbackFor && (!submitter || feedbackFor.id !== submitter.id)
    }
    if (question.type === "matrix_rating") {
      const items = question.matrixItems || []
      return items.every((item) => !!pendingAnswers.current[item.key])
    }
    if (question.type === "number_input") {
      const numericValue = Number(pendingAnswers.current[question.key])
      if (!Number.isFinite(numericValue)) return false
      if (question.min !== undefined && numericValue < question.min) return false
      if (question.max !== undefined && numericValue > question.max) return false
      return true
    }
    if (question.type === "labeled_scale") {
      const picked = Number(pendingAnswers.current[question.key])
      return (
        Number.isInteger(picked) &&
        picked >= (question.min ?? 1) &&
        picked <= (question.max ?? 10)
      )
    }
    if (question.type === "slider") {
      return true
    }
    if (question.type === "slider_with_followup") {
      const detailKey = question.followup?.detailKey || `${question.key}_detail`
      const problem = validateFollowupDetail(
        question,
        pendingAnswers.current[detailKey],
        Number(pendingAnswers.current[question.key])
      )
      if (problem) {
        // This validator otherwise returns bare booleans and sets no message,
        // which would leave the user with a dead button and no explanation.
        setError(problem)
        setShowFollowupMin(true)
        return false
      }
      return true
    }
    if (question.type === "values_with_text") {
      let raw = pendingAnswers.current[question.key] || ""
      if (raw.startsWith(VALUES_VERSION_PREFIX)) raw = raw.slice(VALUES_VERSION_PREFIX.length)
      const indicesPart = raw.split(VALUES_SEP)[0] || ""
      return indicesPart.split(",").some((s) => {
        const n = parseInt(s, 10)
        return Number.isFinite(n) && n >= 0
      })
    }
    const value = pendingAnswers.current[question.key]
    return !!(value && value.trim())
  }

  /** Fetch target's self-feedback and transition to review or skip to next question */
  const fetchingSelfFeedbackRef = useRef(false)
  const lastReviewTargetRef = useRef<string | null>(null)
  function fetchSelfFeedbackAndAdvance(employeeId: string) {
    if (fetchingSelfFeedbackRef.current) return
    fetchingSelfFeedbackRef.current = true
    fetch(`/api/self-feedback/${employeeId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mountedRef.current) return
        fetchingSelfFeedbackRef.current = false
        if (data?.submission?.answers?.length > 0) {
          setSelfFeedbackForTarget({ answers: data.submission.answers })
          // Only wipe review answers when the target actually changed —
          // re-entering the review step for the same person (back-nav, or
          // clicking "keep going" on question 0 again) keeps what was typed.
          if (lastReviewTargetRef.current !== employeeId) {
            lastReviewTargetRef.current = employeeId
            setReviewAnswers({})
          }
          animateTransition(true, () => setPhase("self_review"), historyStateFor("self_review", 0))
        } else {
          // No self-feedback — skip review, go to question 1
          setSelfFeedbackForTarget(null)
          animateTransition(true, () => setCurrentQ(1), historyStateFor("questions", 1))
        }
      })
      .catch(() => {
        fetchingSelfFeedbackRef.current = false
        if (!mountedRef.current) return
        // On error, skip review
        setSelfFeedbackForTarget(null)
        animateTransition(true, () => setCurrentQ(1), historyStateFor("questions", 1))
      })
  }

  function renderQuestion(question: Question) {
    switch (question.type) {
      case "employee_search":
        return (
          <SearchableDropdown
            value={feedbackFor}
            onChange={(employee) => {
              setFeedbackFor(employee)
              if (employee && (!submitter || employee.id !== submitter.id)) {
                safeTimeout(() => {
                  if (!mountedRef.current) return
                  // On a peer path at question 0, fetch self-feedback and go to review
                  if (pathCollectsSelfReview(feedbackPath) && currentQ === 0) {
                    fetchSelfFeedbackAndAdvance(employee.id)
                    return
                  }
                  if (currentQ < questions.length - 1) {
                    animateTransition(true, () => setCurrentQ((prev) => prev + 1), historyStateFor("questions", currentQ + 1))
                  }
                }, 200)
              }
            }}
            filterRole={question.employeeRole}
            excludeEmployeeId={submitter?.id}
            placeholder="search for a teammate..."
          />
        )
      case "star_rating":
        return (
          <StarRating
            value={Number(answers[question.key]) || 0}
            onChange={(value) => setAnswerAndAdvance(question.key, String(value))}
          />
        )
      case "matrix_rating":
        return (
          <MatrixRating
            items={question.matrixItems || []}
            values={Object.fromEntries(
              (question.matrixItems || []).map((item) => [
                item.key,
                Number(answers[item.key]) || 0,
              ])
            )}
            onChange={(key, value) => {
              setAnswer(key, String(value))
              if (matrixAdvanceTimer.current) {
                clearTimeout(matrixAdvanceTimer.current)
                matrixAdvanceTimer.current = null
              }
              const items = question.matrixItems || []
              const allScored = items.every((item) =>
                item.key === key ? value > 0 : Number(pendingAnswers.current[item.key]) > 0
              )
              if (allScored) {
                matrixAdvanceTimer.current = safeTimeout(() => {
                  if (mountedRef.current) goNextWithAnswers()
                  matrixAdvanceTimer.current = null
                }, 200)
              }
            }}
          />
        )
      case "long_text": {
        // Track which question the voice recorder targets
        voiceQuestionKeyRef.current = question.key
        return (
          <>
            <textarea
              value={answers[question.key] || ""}
              onChange={(event) => setAnswer(question.key, event.target.value)}
              rows={5}
              className={fieldClasses({ size: "lg" })}
              placeholder="write it how you would say it."
            />
            {VOICE_ENABLED && (
              <div className="mt-3">
                <VoiceRecorderBar
                  ref={voiceBarRef}
                  onTranscript={handleVoiceTranscript}
                  onStateChange={setVoiceState}
                />
              </div>
            )}
          </>
        )
      }
      case "single_select":
        return (
          <div className="space-y-3">
            {question.options?.map((option) => {
              const active = answers[question.key] === option.key

              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setAnswerAndAdvance(question.key, option.key)}
                  className={[
                    "w-full rounded-[24px] border px-5 py-[18px] text-left transition-all",
                    active
                      ? "border-brand-peach bg-brand-peach text-ink shadow-brand"
                      : "border-line bg-white text-ink hover:-translate-y-0.5 hover:border-black/15",
                  ].join(" ")}
                >
                  <div className="text-base font-semibold">{option.label}</div>
                  {option.description && (
                    <div className="mt-1 text-sm leading-6 text-muted">
                      {option.description}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        )
      case "nps":
        return (
          <NpsScale
            value={answers[question.key] ? Number(answers[question.key]) : null}
            onChange={(value) => setAnswerAndAdvance(question.key, String(value))}
          />
        )
      case "number_input":
        return (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-3">
            <input
              type="number"
              min={question.min}
              max={question.max}
              value={answers[question.key] || ""}
              onChange={(event) => setAnswer(question.key, event.target.value)}
              className={`${fieldClasses({ size: "lg" })} w-full max-w-[11rem] text-center text-3xl font-semibold tracking-[-0.06em] placeholder:text-gray-300 placeholder:font-light`}
              placeholder="50"
            />
            <div className="flex gap-2 text-sm text-muted sm:flex-col sm:gap-0 sm:pb-2">
              <span className="text-xs text-gray-400">50 by default ·</span>
              <span>out of 100</span>
            </div>
          </div>
        )
      case "slider": {
        // Initialize default value so submission always has a number
        const sliderVal = answers[question.key]
        if (!sliderVal) {
          queueMicrotask(() => setAnswer(question.key, "50"))
        }
        const parsedSlider = Number(answers[question.key])
        return (
          <TrustSlider
            value={Number.isFinite(parsedSlider) && sliderVal ? parsedSlider : 50}
            min={question.min}
            max={question.max}
            onChange={(value) => setAnswer(question.key, String(value))}
          />
        )
      }
      case "slider_with_followup": {
        // Initialize default value so submission always has a number
        const compoundSliderVal = answers[question.key]
        if (!compoundSliderVal) {
          queueMicrotask(() => setAnswer(question.key, "50"))
        }
        const parsedCompound = Number(answers[question.key])
        const sliderNum = Number.isFinite(parsedCompound) && compoundSliderVal ? parsedCompound : 50
        const fu = question.followup
        const isHigh = fu ? sliderNum >= fu.threshold : false
        const followupPrompt = fu ? (isHigh ? fu.highPrompt : fu.lowPrompt) : ""
        const followupPlaceholder = fu ? (isHigh ? (fu.highPlaceholder || "") : (fu.lowPlaceholder || "")) : ""
        const detailKey = fu?.detailKey || `${question.key}_detail`
        voiceQuestionKeyRef.current = detailKey
        const detailValue = answers[detailKey] || ""
        const detailLength = detailValue.trim().length
        const minDetail = requiredDetailLength(question, sliderNum)
        const detailShort = minDetail > 0 && detailLength < minDetail
        // Reveal when the slider has been touched, but also whenever there is
        // already text (so a Back-then-Next round trip doesn't re-hide a filled
        // field) or when a minimum is actively blocking.
        const followupOpen = sliderTouched || detailValue.length > 0 || showFollowupMin
        return (
          <div className="space-y-6">
            <TrustSlider
              value={sliderNum}
              min={question.min}
              max={question.max}
              onChange={(value) => {
                if (!sliderTouched) setSliderTouched(true)
                setAnswer(question.key, String(value))
              }}
            />
            {/* Follow-up appears once the user engages with the slider */}
            <div
              className={[
                "space-y-2 transition-all duration-300 overflow-hidden",
                followupOpen
                  ? "opacity-100 max-h-[480px]"
                  : "opacity-0 max-h-0",
              ].join(" ")}
            >
              <p className="text-sm font-semibold text-ink">
                {followupPrompt}
                {minDetail > 0 && (
                  <span className="ml-1 font-normal text-muted">(required)</span>
                )}
              </p>
              <textarea
                value={detailValue}
                onChange={(e) => setAnswer(detailKey, e.target.value)}
                rows={3}
                maxLength={4000}
                className={fieldClasses({
                  size: "lg",
                  // Red as soon as there is text that is too short, not only
                  // after a rejected click. Stays neutral while still empty so
                  // the field does not open already shouting.
                  hasError: detailShort && (detailValue.length > 0 || showFollowupMin),
                })}
                placeholder={followupPlaceholder}
              />
              {minDetail > 0 && (
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="font-medium text-[#d35b52]">
                    {detailShort && (detailValue.length > 0 || showFollowupMin)
                      ? `a little more, please — ${minDetail} characters minimum`
                      : ""}
                  </span>
                  <span
                    className={
                      detailShort
                        ? "font-semibold text-[#d35b52]"
                        : "text-muted/60"
                    }
                  >
                    {detailShort
                      ? `${detailLength}/${minDetail} minimum`
                      : `${detailLength} characters`}
                  </span>
                </div>
              )}
              {VOICE_ENABLED && (
                <div className="mt-1">
                  <VoiceRecorderBar
                    ref={voiceBarRef}
                    onTranscript={handleVoiceTranscript}
                    onStateChange={setVoiceState}
                  />
                </div>
              )}
            </div>
          </div>
        )
      }
      case "labeled_scale": {
        const scale = question.scale
        const detailKey = scale?.detailKey || `${question.key}_detail`
        voiceQuestionKeyRef.current = detailKey
        const rawPick = answers[question.key]
        const picked = rawPick ? Number(rawPick) : null
        const detailValue = answers[detailKey] || ""
        // Same reveal as the trust slider: the follow-up opens once a point is
        // picked, and stays open if there is already text (Back-then-Next).
        const followupOpen = picked !== null || detailValue.length > 0
        return (
          <div className="space-y-6">
            <LabeledScale
              value={picked !== null && Number.isFinite(picked) ? picked : null}
              min={question.min ?? 1}
              max={question.max ?? 10}
              labels={scale?.labels ?? []}
              ariaLabel={question.text}
              onChange={(value) => setAnswer(question.key, String(value))}
            />
            {scale && (
              <div
                className={[
                  "space-y-2 transition-all duration-300 overflow-hidden",
                  followupOpen ? "opacity-100 max-h-[480px]" : "opacity-0 max-h-0",
                ].join(" ")}
              >
                <p className="text-sm font-semibold text-ink">
                  {scale.detailPrompt}
                  <span className="ml-1 font-normal text-muted">(optional)</span>
                </p>
                <textarea
                  value={detailValue}
                  onChange={(e) => setAnswer(detailKey, e.target.value)}
                  rows={3}
                  maxLength={4000}
                  className={fieldClasses({ size: "lg" })}
                  placeholder={scale.detailPlaceholder || ""}
                />
                {VOICE_ENABLED && (
                  <div className="mt-1">
                    <VoiceRecorderBar
                      ref={voiceBarRef}
                      onTranscript={handleVoiceTranscript}
                      onStateChange={setVoiceState}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )
      }
      case "values_with_text": {
        voiceQuestionKeyRef.current = question.key
        return (
          <>
            <ValuesMultiSelect
              value={answers[question.key] || ""}
              onChange={(value) => setAnswer(question.key, value)}
            />
            {VOICE_ENABLED && (
              <div className="mt-3">
                <VoiceRecorderBar
                  ref={voiceBarRef}
                  onTranscript={handleVoiceTranscript}
                  onStateChange={setVoiceState}
                />
              </div>
            )}
          </>
        )
      }
      case "dropdown":
        return (
          <select
            value={answers[question.key] || ""}
            onChange={(event) => {
              if (event.target.value) {
                setAnswerAndAdvance(question.key, event.target.value)
              } else {
                setAnswer(question.key, event.target.value)
              }
            }}
            className={fieldClasses({ size: "lg" })}
          >
            <option value="">choose one</option>
            {question.options?.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        )
      default:
        return null
    }
  }

  if (phase === "done") {
    const restartButton = buttonClasses({ accent: feedbackAccent, variant: "solid", size: "lg" })

    return (
      <div className="min-h-screen">
        <Navbar />
        <main className="mx-auto flex min-h-[calc(100vh-76px)] max-w-4xl items-center px-4 py-6 pb-16 sm:px-6 sm:py-12 sm:pb-12">
          <BrandPanel accent={feedbackAccent} tone="plain" className="w-full p-8 sm:p-12">
            <div className="mx-auto max-w-xl text-center">
              <div className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-full border border-brand-peach/50 bg-brand-peach/25">
                <PillarMark accent={feedbackAccent} className="scale-125" />
              </div>
              <SectionHeading
                accent={feedbackAccent}
                eyebrow="all set"
                title="we have your feedback"
                description="thanks. clear notes make the next step easier for all of us."
                align="center"
              />
              {error && (
                <div className="mt-4 rounded-[18px] border border-brand-danger/30 bg-brand-danger/10 px-4 py-3 text-sm text-brand-danger">
                  {error}
                </div>
              )}
              <div className="mt-8 flex justify-center">
                <button type="button" className={restartButton.className} style={restartButton.style} onClick={resetForm}>
                  send another one
                </button>
              </div>
            </div>
          </BrandPanel>
        </main>
      </div>
    )
  }

  const nextButton = buttonClasses({ accent: feedbackAccent, variant: "solid", size: "lg" })
  const backButton = buttonClasses({ accent: "ink", variant: "ghost", size: "sm" })

  if (isKudos) {
    return (
      <div className="min-h-screen pb-24 sm:pb-0">
        <Navbar />
        {showBirthdayDialog && (
          <BirthdayDialog onSaved={() => {
            setShowBirthdayDialog(false)
            if (submitter) {
              setSubmitter({ ...submitter, birthday: new Date().toISOString().split('T')[0] })
            }
          }} />
        )}
        <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-12">
          <KudosCard />
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      {showBirthdayDialog && (
        <BirthdayDialog onSaved={(birthday) => {
          setShowBirthdayDialog(false)
          if (submitter && phase === "identify") {
            const updated = { ...submitter, birthday }
            setSubmitter(updated)
            safeTimeout(() => {
              if (!mountedRef.current) return
              if (deepLinkedPath && gateChecksLoaded) {
                startPipeline(deepLinkedPath)
              } else {
                animateTransition(true, () => setPhase("route"), historyStateFor("route", 0))
              }
            }, 300)
          }
        }} />
      )}

      {/* Solid, not translucent — this sits directly under the chrome-surface
          navbar; stacking two blurred glass layers back-to-back reads as mush. */}
      <div className="sticky top-[52px] sm:top-[64px] z-40 border-b border-line bg-canvas">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:py-3 sm:px-6">
          {/* Stage stepper pills — only mid-pipeline, not on identify/route */}
          {stages.length > 1 && phase !== "identify" && phase !== "route" && (
            <div className="flex items-center gap-1.5 mb-2.5 overflow-x-auto">
              {stages.map((stage, idx) => {
                const isDone = idx < currentStageIndex
                const isCurrent = idx === currentStageIndex && phase !== "stage_complete"
                const isUpcoming = !isDone && !isCurrent
                return (
                  <div key={stage} className="flex items-center gap-1.5">
                    {idx > 0 && (
                      <div className={`h-px w-3 sm:w-5 transition-colors duration-300 ${isDone ? "bg-brand-peach" : "bg-black/10"}`} />
                    )}
                    <div
                      className={[
                        "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-[0.04em] transition-all duration-300 whitespace-nowrap",
                        isDone
                          ? "bg-brand-peach/20 text-ink/70"
                          : isCurrent
                          ? "bg-brand-peach text-ink shadow-sm"
                          : "bg-black/[0.04] text-muted",
                      ].join(" ")}
                    >
                      {isDone && (
                        <svg className="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                      {isUpcoming && (
                        <span className="text-[10px] text-muted/60">{idx + 1}</span>
                      )}
                      {STAGE_LABELS[stage]}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <div className="flex items-center justify-between gap-3 sm:gap-4">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/[0.06]">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progress}%`, background: "linear-gradient(90deg, #f5bb9f, #f7cbb2)" }}
              />
            </div>
            <div className="text-sm font-semibold tracking-[-0.03em] text-ink">{progress}%</div>
          </div>
          {recipientPinVisible && feedbackFor && (
            <div className="mt-2.5 flex items-center gap-2 lg:hidden">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                style={{ backgroundColor: getAvatarColor(feedbackFor.name) }}
              >
                {getInitials(feedbackFor.name)}
              </span>
              <span className="truncate text-sm text-muted">
                giving feedback to <span className="font-semibold text-ink">{feedbackFor.name}</span>
              </span>
            </div>
          )}
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-12">
        <div className="grid gap-5 sm:gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
          {/* Default (non-blocking) mode, not "wait" — the new step must always
              be able to mount immediately, even if the outgoing step's exit
              animation is slow or (in dev/StrictMode) never resolves. Both
              steps share one grid cell while they overlap, so there's no
              layout jump between differently-sized steps. */}
          <div className="grid">
          <AnimatePresence initial={false} custom={direction}>
          <motion.div
            key={stepKey}
            custom={direction}
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={stepTransition}
            style={{ gridArea: "1 / 1" }}
            className="space-y-6"
          >
            {phase !== "identify" && phase !== "submitting" && phase !== "stage_complete" && (
              <button type="button" className={backButton.className} style={backButton.style} onClick={goBack}>
                go back
              </button>
            )}

            {phase === "identify" && (
              <>
                <BrandPanel accent={feedbackAccent} tone="plain" className="p-6 sm:p-8">
                  <SectionHeading
                    accent={feedbackAccent}
                    eyebrow="who are we hearing from?"
                    title={submitter ? `hey, ${submitter.name.split(" ")[0]}` : "start with your name"}
                    description={submitter
                      ? "this is you, right? hit keep going to start."
                      : "we keep it simple. pick yourself first, then we will route the rest."}
                  />
                  <div className="mt-8">
                  {submitter ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3 rounded-[24px] border border-brand-peach/40 bg-brand-peach/10 px-5 py-4">
                        <span className="text-lg font-semibold text-ink">{submitter.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleWrongAccount}
                        className="text-sm text-muted underline decoration-line underline-offset-4 hover:text-ink"
                      >
                        wrong account? sign out
                      </button>
                    </div>
                  ) : (
                    <SearchableDropdown
                      value={submitter}
                      onChange={(employee) => {
                        setSubmitter(employee)
                        if (employee) {
                          safeTimeout(() => {
                            if (!mountedRef.current) return
                            animateTransition(true, () => setPhase("route"), historyStateFor("route", 0))
                          }, 200)
                        }
                      }}
                      placeholder="search for your name..."
                    />
                  )}
                </div>
              </BrandPanel>
              </>
            )}

            {phase === "route" && (
              <BrandPanel accent={feedbackAccent} tone="plain" className="p-6 sm:p-8">
                <SectionHeading
                  accent={feedbackAccent}
                  eyebrow="what are we writing?"
                  title="pick the lane"
                  description="we'll walk through each type in order. start with self-reflection, then build3, then review others. pick where you want to start."
                />
                <div className="mt-8 space-y-3">
                  {pathOptions.map((option) => {
                    // Precedence, not "either". In a gated run these differ on
                    // purpose — intendedPath is the lane you chose, feedbackPath
                    // is the stage you start on — so `||` lit up two cards at
                    // once (intern AND self reflection). The "current route"
                    // panel already resolved it this way; this matches it.
                    const active = (intendedPath ?? feedbackPath) === option.key
                    const needsGates = option.key !== "self" && option.key !== "build3"
                    const waiting = needsGates && !gateChecksLoaded
                    return (
                      <button
                        key={option.key}
                        type="button"
                        disabled={waiting}
                        onClick={() => {
                          setFeedbackPath(option.key)
                          setError("")
                          safeTimeout(() => {
                            if (!mountedRef.current) return
                            startPipeline(option.key)
                          }, 200)
                        }}
                        className={[
                          "w-full rounded-[26px] border px-5 py-5 text-left transition-all",
                          waiting
                            ? "border-line bg-white/60 opacity-60 cursor-wait"
                            : active
                            ? "border-brand-peach bg-brand-peach text-ink shadow-brand"
                            : "border-line bg-white/86 hover:-translate-y-0.5 hover:border-black/15",
                        ].join(" ")}
                      >
                        <div className="text-lg font-semibold tracking-[-0.04em] text-ink">
                          {option.label}
                        </div>
                        <div className="mt-1 text-sm leading-6 text-muted">{option.blurb}</div>
                      </button>
                    )
                  })}
                </div>
              </BrandPanel>
            )}

            {/* Stage complete celebration — auto-transitions after 1.5s */}
            {phase === "stage_complete" && (() => {
              const completedLabel = STAGE_LABELS[feedbackPath || "self"]
              const nextIdx = currentStageIndex + 1
              const nextLabel = nextIdx < stages.length ? STAGE_LABELS[stages[nextIdx]] : ""
              return (
                <BrandPanel accent={feedbackAccent} tone="soft" className="p-8 sm:p-10 text-center">
                  <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full border border-brand-peach/50 bg-brand-peach/25">
                    <svg className="h-7 w-7 text-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div className="text-lg font-semibold tracking-[-0.03em] text-ink">
                    {completedLabel} done
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    nice one — moving to {nextLabel} now
                  </p>
                  <div className="mt-4 mx-auto h-1 w-16 overflow-hidden rounded-full bg-black/[0.06]">
                    <div className="h-full rounded-full animate-[progressFill_1.5s_ease-out_forwards]" style={{ background: "linear-gradient(90deg, #f5bb9f, #f7cbb2)" }} />
                  </div>
                </BrandPanel>
              )
            })()}

            {phase === "self_review" && selfFeedbackForTarget && feedbackFor && (
              <SelfReviewStep
                feedbackForName={feedbackFor.name}
                answers={selfFeedbackForTarget.answers}
                reviewAnswers={reviewAnswers}
                onReviewChange={(key, value) =>
                  setReviewAnswers((prev) => ({ ...prev, [key]: value }))
                }
              />
            )}

            {phase === "questions" && questions[currentQ] && (
              <>
                {/* Inline context banner for gate stages */}
                {stages.length > 1 && currentQ === 0 && currentStageIndex < stages.length - 1 && (
                  <div className="rounded-[20px] border border-brand-peach/25 bg-brand-peach/8 px-5 py-3.5 text-sm text-ink/80">
                    <span className="font-semibold">{STAGE_LABELS[feedbackPath || "self"]}</span>
                    {" — "}
                    {currentStageIndex === 0
                      ? `quick step before your ${STAGE_LABELS[stages[stages.length - 1]]}`
                      : `almost there, then straight to ${STAGE_LABELS[stages[stages.length - 1]]}`
                    }
                  </div>
                )}
                <BrandPanel accent={feedbackAccent} tone="plain" className="p-6 sm:p-8">
                  <SectionHeading
                    accent={feedbackAccent}
                    eyebrow={stages.length > 1
                      ? `${STAGE_LABELS[feedbackPath || "self"]} · ${currentQ + 1} of ${questions.length}`
                      : `question ${currentQ + 1} of ${questions.length}`}
                    title={questions[currentQ].text}
                    description={questions[currentQ].subtext}
                  />
                  <div className="mt-8">{renderQuestion(questions[currentQ])}</div>
                </BrandPanel>
              </>
            )}

            {phase === "submitting" && (
              <BrandPanel accent={feedbackAccent} tone="soft" className="p-8 text-center">
                <div className="mb-4 flex justify-center"><OrbLoader size={64} /></div>
                <div className="text-lg font-semibold tracking-[-0.03em] text-ink">
                  sending it through
                </div>
                <p className="mt-2 text-sm leading-6 text-muted">
                  we are packaging your answers and handing them off.
                </p>
              </BrandPanel>
            )}

            {error && (
              <NoticeCard accent={feedbackAccent} title="one quick fix">
                {error}
              </NoticeCard>
            )}

            {/* Spacer for sticky bottom bar + tab bar on mobile */}
            {phase !== "submitting" && phase !== "stage_complete" && <div className="h-24 sm:hidden" />}

            {/* Desktop inline action bar */}
            {phase !== "submitting" && phase !== "stage_complete" && (
              <div className="hidden sm:flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className={nextButton.className}
                  style={nextButton.style}
                  onClick={goNext}
                  disabled={voiceState === "transcribing" || followupBlocking}
                >
                  {voiceState === "recording"
                    ? "finish recording"
                    : voiceState === "transcribing"
                    ? "transcribing..."
                    : phase === "questions" && currentQ === questions.length - 1
                    ? (stages.length > 1 && currentStageIndex < stages.length - 1 ? "next step" : "send it")
                    : "keep going"}
                </button>
                {phase === "questions" && questions[currentQ]?.optional && (
                  <button
                    type="button"
                    onClick={goNext}
                    className="text-sm font-semibold text-muted hover:text-ink transition-colors"
                  >
                    skip
                  </button>
                )}
                {voiceState === "idle" && (
                  <div className="rounded-full border border-line bg-white/86 px-3 py-2 text-xs font-semibold tracking-[0.08em] text-muted">
                    press enter to keep moving
                  </div>
                )}
              </div>
            )}
          </motion.div>
          </AnimatePresence>
          </div>

          <div className="hidden lg:block space-y-4 lg:sticky lg:top-[142px] lg:self-start">
            {recipientPinVisible && feedbackFor && (
              <BrandPanel accent={feedbackAccent} tone="plain" className="p-5">
                <div className="text-xs font-semibold tracking-[0.08em] text-muted">
                  giving feedback to
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: getAvatarColor(feedbackFor.name) }}
                  >
                    {getInitials(feedbackFor.name)}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold tracking-[-0.02em] text-ink">
                      {feedbackFor.name}
                    </div>
                    <div className="text-sm text-muted">
                      {STAGE_LABELS[feedbackPath || "intern"]}
                    </div>
                  </div>
                </div>
              </BrandPanel>
            )}
            {phase === "self_review" && selfFeedbackForTarget && feedbackFor ? (
              <SelfReviewSidebar
                feedbackForName={feedbackFor.name}
                answers={selfFeedbackForTarget.answers}
              />
            ) : (
            <BrandPanel accent={feedbackAccent} tone="soft" className="brand-lines brand-pillars p-6">
              <div className="flex items-center gap-2">
                <PillarMark accent={feedbackAccent} />
                <h2 className="text-sm font-semibold text-ink">how we keep this useful</h2>
              </div>
              <div className="mt-5 grid gap-3">
                <StatPill
                  accent={feedbackAccent}
                  label="voice"
                  value="direct, warm, human"
                  detail="short answers beat vague essays every time."
                />
                <StatPill
                  accent={feedbackAccent}
                  label="pace"
                  value="one step at a time"
                  detail="we keep each question focused so it does not feel like homework."
                />
                <StatPill
                  accent={feedbackAccent}
                  label="use"
                  value="feedback that moves"
                  detail="we are after clarity, not fluff. slightly quirky is welcome."
                />
              </div>
            </BrandPanel>
            )}

            <BrandPanel accent={feedbackAccent} tone="washed" className="brand-lines p-6">
              <div className="text-xs font-semibold tracking-[0.08em] text-muted">
                current route
              </div>
              <div className="mt-2 text-2xl font-bold tracking-[-0.05em] text-ink">
                {(intendedPath || feedbackPath) ? pathOptions.find((option) => option.key === (intendedPath || feedbackPath))?.label : "not picked yet"}
              </div>
              <p className="mt-2 text-sm leading-6 text-muted">
                {(intendedPath || feedbackPath)
                  ? pathOptions.find((option) => option.key === (intendedPath || feedbackPath))?.blurb
                  : "choose the route first and we will tailor the rest."}
              </p>
              {stages.length > 1 && currentStageIndex < stages.length - 1 && (
                <div className="mt-3 rounded-full border border-brand-peach/30 bg-brand-peach/10 px-3 py-1.5 text-[11px] font-semibold text-ink/70">
                  step {currentStageIndex + 1} of {stages.length} — {STAGE_LABELS[feedbackPath || "self"]}
                </div>
              )}
              <div className="mt-5 h-px w-full bg-black/[0.08]" />
              <div className="mt-5 text-sm leading-6 text-muted">
                we speak plainly here: kind, clear, and not too polished for our own good.
              </div>
            </BrandPanel>
          </div>
        </div>
      </main>

      {/* Mobile sticky bottom action bar — sits above the tab bar */}
      {phase !== "submitting" && phase !== "stage_complete" && (
        <div className="fixed bottom-[calc(44px+env(safe-area-inset-bottom,0px))] left-0 right-0 z-40 flex items-center justify-center gap-3 px-4 pb-1 sm:hidden">
          {phase === "questions" && questions[currentQ]?.optional && (
            <button
              type="button"
              onClick={goNext}
              className="text-sm font-semibold text-muted"
            >
              skip
            </button>
          )}
          <button
            type="button"
            className={`${nextButton.className} !px-10 !py-2.5 !text-sm`}
            style={nextButton.style}
            onClick={goNext}
            disabled={voiceState === "transcribing" || followupBlocking}
          >
            {voiceState === "recording"
              ? "finish recording"
              : voiceState === "transcribing"
              ? "transcribing..."
              : phase === "questions" && currentQ === questions.length - 1
              ? (stages.length > 1 && currentStageIndex < stages.length - 1 ? "next step" : "send it")
              : "keep going"}
          </button>
        </div>
      )}
    </div>
  )
}
