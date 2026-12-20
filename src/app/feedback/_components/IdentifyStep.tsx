"use client"

import SearchableDropdown from "@/components/SearchableDropdown"
import { BrandPanel, SectionHeading } from "@/components/ui/brand"
import type { Employee } from "@/lib/types"
import { feedbackAccent } from "../flow"

/** Step 1: confirm who is writing. */
export default function IdentifyStep({
  submitter,
  onSubmitterChange,
  onWrongAccount,
}: {
  submitter: Employee | null
  onSubmitterChange: (employee: Employee | null) => void
  onWrongAccount: () => void
}) {
  return (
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
            onClick={onWrongAccount}
            className="text-sm text-muted underline decoration-line underline-offset-4 hover:text-ink"
          >
            wrong account? sign out
          </button>
        </div>
      ) : (
        <SearchableDropdown
          value={submitter}
          onChange={onSubmitterChange}
          placeholder="search for your name..."
        />
      )}
    </div>
  </BrandPanel>
  )
}
