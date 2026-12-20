"use client"

import Navbar from "@/components/Navbar"
import { BrandPanel, PillarMark, SectionHeading, buttonClasses } from "@/components/ui/brand"
import { feedbackAccent } from "../flow"

/** Shown after the last stage is sent. */
export default function DoneScreen({ error, onRestart }: { error: string; onRestart: () => void }) {
  const restartButton = buttonClasses({ accent: feedbackAccent, variant: "solid", size: "lg" })

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex min-h-[calc(100vh-76px)] max-w-4xl items-center px-4 py-6 pb-16 sm:px-6 sm:py-12 sm:pb-12">
        <BrandPanel accent={feedbackAccent} tone="plain" className="w-full p-8 sm:p-12">
          <div className="mx-auto max-w-xl text-center">
            <div className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-full border border-brand-peach/50 bg-brand-peach/25">
              <PillarMark accent={feedbackAccent} className="scale-125" />
            </div>
            <SectionHeading
              accent={feedbackAccent}
              eyebrow="all set"
              title="we have your feedback"
              description="thanks. clear notes make the next step easier for all of us."
              align="center"
            />
            {error && (
              <div className="mt-4 rounded-[18px] border border-brand-danger/30 bg-brand-danger/10 px-4 py-3 text-sm text-brand-danger">
                {error}
              </div>
            )}
            <div className="mt-8 flex justify-center">
              <button type="button" className={restartButton.className} style={restartButton.style} onClick={onRestart}>
                send another one
              </button>
            </div>
          </div>
        </BrandPanel>
      </main>
    </div>
  )
}
