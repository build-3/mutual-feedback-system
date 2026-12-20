"use client"

import { BrandPanel } from "@/components/ui/brand"
import type { FeedbackPath } from "@/lib/brand"
import { STAGE_LABELS, feedbackAccent } from "../flow"

/** Short celebration between stages. The page moves on by itself after 1.5s. */
export default function StageCompleteStep({
  feedbackPath,
  stages,
  currentStageIndex,
}: {
  feedbackPath: FeedbackPath | null
  stages: FeedbackPath[]
  currentStageIndex: number
}) {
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
}
