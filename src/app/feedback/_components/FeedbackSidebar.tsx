"use client"

import { SelfReviewSidebar } from "@/components/SelfReviewStep"
import { BrandPanel, PillarMark, StatPill } from "@/components/ui/brand"
import type { FeedbackPath, getFeedbackPathOptions } from "@/lib/brand"
import { getAvatarColor, getInitials } from "@/lib/insights-helpers"
import type { Employee } from "@/lib/types"
import { STAGE_LABELS, feedbackAccent, type Phase, type SelfFeedbackData } from "../flow"

/** Right column on large screens: who it is for, tips or their self-review, and the current route. */
export default function FeedbackSidebar({
  phase,
  recipientPinVisible,
  feedbackFor,
  feedbackPath,
  intendedPath,
  selfFeedbackForTarget,
  pathOptions,
  stages,
  currentStageIndex,
}: {
  phase: Phase
  recipientPinVisible: boolean
  feedbackFor: Employee | null
  feedbackPath: FeedbackPath | null
  intendedPath: FeedbackPath | null
  selfFeedbackForTarget: SelfFeedbackData | null
  pathOptions: ReturnType<typeof getFeedbackPathOptions>
  stages: FeedbackPath[]
  currentStageIndex: number
}) {
  return (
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
  )
}
