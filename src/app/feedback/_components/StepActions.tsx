"use client"

import { buttonClasses } from "@/components/ui/brand"
import { feedbackAccent } from "../flow"

type Props = {
  label: string
  onNext: () => void
  disabled: boolean
  /** Optional question: offer a skip link. */
  showSkip: boolean
  /** Voice recorder idle: show the "press enter" hint (desktop only). */
  showEnterHint: boolean
}

/** Primary action row under the step on desktop. */
export function DesktopStepActions({ label, onNext, disabled, showSkip, showEnterHint }: Props) {
  const nextButton = buttonClasses({ accent: feedbackAccent, variant: "solid", size: "lg" })
  return (
    <div className="hidden sm:flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={nextButton.className}
        style={nextButton.style}
        onClick={onNext}
        disabled={disabled}
      >
        {label}
      </button>
      {showSkip && (
        <button
          type="button"
          onClick={onNext}
          className="text-sm font-semibold text-muted hover:text-ink transition-colors"
        >
          skip
        </button>
      )}
      {showEnterHint && (
        <div className="rounded-full border border-line bg-white/86 px-3 py-2 text-xs font-semibold tracking-[0.08em] text-muted">
          press enter to keep moving
        </div>
      )}
    </div>
  )
}

/** Mobile sticky bottom action bar. Sits above the tab bar. */
export function MobileStepActions({ label, onNext, disabled, showSkip }: Omit<Props, "showEnterHint">) {
  const nextButton = buttonClasses({ accent: feedbackAccent, variant: "solid", size: "lg" })
  return (
    <div className="fixed bottom-[calc(44px+env(safe-area-inset-bottom,0px))] left-0 right-0 z-40 flex items-center justify-center gap-3 px-4 pb-1 sm:hidden">
      {showSkip && (
        <button
          type="button"
          onClick={onNext}
          className="text-sm font-semibold text-muted"
        >
          skip
        </button>
      )}
      <button
        type="button"
        className={`${nextButton.className} !px-10 !py-2.5 !text-sm`}
        style={nextButton.style}
        onClick={onNext}
        disabled={disabled}
      >
        {label}
      </button>
    </div>
  )
}
