"use client"

import type { ReactNode } from "react"
import { BrandPanel, SectionHeading } from "@/components/ui/brand"
import type { FeedbackPath } from "@/lib/brand"
import type { Question } from "@/lib/questions"
import { STAGE_LABELS, feedbackAccent } from "../flow"

/** One question: an optional stage banner, the heading, and the input (children). */
export default function QuestionStep({
  question,
  currentQ,
  questionCount,
  feedbackPath,
  stages,
  currentStageIndex,
  children,
}: {
  question: Question
  currentQ: number
  questionCount: number
  feedbackPath: FeedbackPath | null
  stages: FeedbackPath[]
  currentStageIndex: number
  children: ReactNode
}) {
  return (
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
            ? `${STAGE_LABELS[feedbackPath || "self"]} · ${currentQ + 1} of ${questionCount}`
            : `question ${currentQ + 1} of ${questionCount}`}
          title={question.text}
          description={question.subtext}
        />
        <div className="mt-8">{children}</div>
      </BrandPanel>
    </>
  )
}
