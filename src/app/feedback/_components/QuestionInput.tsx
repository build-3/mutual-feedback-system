"use client"

import dynamic from "next/dynamic"
import type { MutableRefObject, ReactNode } from "react"
import SearchableDropdown from "@/components/SearchableDropdown"
import { fieldClasses } from "@/components/ui/brand"
import { type Question, requiredDetailLength } from "@/lib/questions"
import type { Employee } from "@/lib/types"

const MatrixRating = dynamic(() => import("@/components/MatrixRating"), { ssr: false })
const NpsScale = dynamic(() => import("@/components/NpsScale"), { ssr: false })
const StarRating = dynamic(() => import("@/components/StarRating"), { ssr: false })
const TrustSlider = dynamic(() => import("@/components/TrustSlider"), { ssr: false })
const LabeledScale = dynamic(() => import("@/components/LabeledScale"), { ssr: false })
const ValuesMultiSelect = dynamic(() => import("@/components/ValuesMultiSelect"), { ssr: false })

type Props = {
  question: Question
  answers: Record<string, string>
  setAnswer: (key: string, value: string) => void
  setAnswerAndAdvance: (key: string, value: string) => void
  feedbackFor: Employee | null
  submitterId?: string
  /** employee_search: the page decides where to go next. */
  onEmployeeChange: (employee: Employee | null) => void
  /** matrix_rating: the page owns the auto-advance timer. */
  onMatrixChange: (question: Question, key: string, value: number) => void
  sliderTouched: boolean
  onSliderTouched: () => void
  showFollowupMin: boolean
  /** Written during render so the voice recorder knows which field it fills. */
  voiceQuestionKeyRef: MutableRefObject<string>
  /** The voice recorder bar, or null when voice input is off. */
  voiceBar: ReactNode
}

/** The input for one question, chosen by question.type. */
export default function QuestionInput({
  question,
  answers,
  setAnswer,
  setAnswerAndAdvance,
  feedbackFor,
  submitterId,
  onEmployeeChange,
  onMatrixChange,
  sliderTouched,
  onSliderTouched,
  showFollowupMin,
  voiceQuestionKeyRef,
  voiceBar,
}: Props) {
  switch (question.type) {
    case "employee_search":
      return (
        <SearchableDropdown
          value={feedbackFor}
          onChange={onEmployeeChange}
          filterRole={question.employeeRole}
          excludeEmployeeId={submitterId}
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
          onChange={(key, value) => onMatrixChange(question, key, value)}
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
          {voiceBar && <div className="mt-3">{voiceBar}</div>}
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
              if (!sliderTouched) onSliderTouched()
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
            {voiceBar && <div className="mt-1">{voiceBar}</div>}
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
              {voiceBar && <div className="mt-1">{voiceBar}</div>}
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
          {voiceBar && <div className="mt-3">{voiceBar}</div>}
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
