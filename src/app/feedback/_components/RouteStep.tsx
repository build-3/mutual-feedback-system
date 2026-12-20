"use client"

import { BrandPanel, SectionHeading } from "@/components/ui/brand"
import type { FeedbackPath, getFeedbackPathOptions } from "@/lib/brand"
import { feedbackAccent } from "../flow"

/** Step 2: pick which kind of feedback to write. */
export default function RouteStep({
  pathOptions,
  intendedPath,
  feedbackPath,
  gateChecksLoaded,
  onPick,
}: {
  pathOptions: ReturnType<typeof getFeedbackPathOptions>
  intendedPath: FeedbackPath | null
  feedbackPath: FeedbackPath | null
  gateChecksLoaded: boolean
  onPick: (path: FeedbackPath) => void
}) {
  return (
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
              onClick={() => onPick(option.key)}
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
  )
}
