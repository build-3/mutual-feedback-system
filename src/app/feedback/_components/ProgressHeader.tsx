"use client"

import { getAvatarColor, getInitials } from "@/lib/insights-helpers"
import type { FeedbackPath } from "@/lib/brand"
import type { Employee } from "@/lib/types"
import { STAGE_LABELS, type Phase } from "../flow"

/**
 * Sticky bar under the navbar: stage pills, progress bar, and (mobile) who the
 * feedback is for. Solid, not translucent: it sits directly under the
 * chrome-surface navbar, and two blurred glass layers back to back read as mush.
 */
export default function ProgressHeader({
  stages,
  phase,
  currentStageIndex,
  progress,
  recipientPinVisible,
  feedbackFor,
}: {
  stages: FeedbackPath[]
  phase: Phase
  currentStageIndex: number
  progress: number
  recipientPinVisible: boolean
  feedbackFor: Employee | null
}) {
  return (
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
  )
}
