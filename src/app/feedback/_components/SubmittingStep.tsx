"use client"

import { BrandPanel } from "@/components/ui/brand"
import OrbLoader from "@/components/ui/OrbLoader"
import { feedbackAccent } from "../flow"

/** Shown while the answers are sent. */
export default function SubmittingStep() {
  return (
    <BrandPanel accent={feedbackAccent} tone="soft" className="p-8 text-center">
      <div className="mb-4 flex justify-center"><OrbLoader size={64} /></div>
      <div className="text-lg font-semibold tracking-[-0.03em] text-ink">
        sending it through
      </div>
      <p className="mt-2 text-sm leading-6 text-muted">
        we are packaging your answers and handing them off.
      </p>
    </BrandPanel>
  )
}
