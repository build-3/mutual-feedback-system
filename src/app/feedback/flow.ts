import { SCREEN_ACCENTS, type FeedbackPath } from "@/lib/brand"
import type { Employee } from "@/lib/types"

/**
 * Shared types, constants and draft storage for the feedback flow.
 * The state machine lives in page.tsx; the screens live in _components/.
 */

export type SelfFeedbackAnswer = {
  question_key: string
  question_text: string
  answer_value: string
}

export type SelfFeedbackData = {
  answers: SelfFeedbackAnswer[]
}

export const VOICE_ENABLED = process.env.NEXT_PUBLIC_VOICE_ENABLED === "true"

export const VALID_PATHS = new Set<FeedbackPath>(["intern", "build3", "full_timer", "self", "adhoc"])

export type Phase = "identify" | "route" | "questions" | "self_review" | "stage_complete" | "submitting" | "done"

/** Shape stored in window.history state entries so back/forward can restore
 *  (or safely refuse to restore) a form position. `gen` marks which "run" of
 *  the form the entry belongs to; `stagePath`/`stageIdx` pin the entry to a
 *  pipeline stage so back can never resurface a submitted or wiped stage. */
export type FormHistoryState = {
  formPhase: Phase
  formQ: number
  stagePath: FeedbackPath | null
  stageIdx: number
  gen: number
}

/** Human-readable labels for stage pills in the stepper */
export const STAGE_LABELS: Record<FeedbackPath, string> = {
  self: "self-reflection",
  build3: "build3 feedback",
  full_timer: "full timer review",
  intern: "intern review",
  adhoc: "quick note",
}

export const feedbackAccent = SCREEN_ACCENTS.feedback

/** Draft persistence — typed answers survive refreshes and accidental
 *  navigation. Stored in localStorage with a TTL; cleared on submit/reset. */
export const DRAFT_KEY = "b3-feedback-draft-v1"
export const DRAFT_TTL_MS = 12 * 60 * 60 * 1000

export type FeedbackDraft = {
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

export function readDraft(): FeedbackDraft | null {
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

export function clearDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY)
  } catch {
    // storage unavailable — nothing to clear
  }
}

/** Label for the primary button. One source for the desktop and mobile bars. */
export function nextButtonLabel({
  voiceState,
  isLastQuestion,
  hasLaterStage,
}: {
  voiceState: string
  isLastQuestion: boolean
  hasLaterStage: boolean
}): string {
  if (voiceState === "recording") return "finish recording"
  if (voiceState === "transcribing") return "transcribing..."
  if (isLastQuestion) return hasLaterStage ? "next step" : "send it"
  return "keep going"
}
