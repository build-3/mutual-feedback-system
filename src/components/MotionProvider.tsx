"use client"

import { MotionConfig } from "framer-motion"
import type { ReactNode } from "react"

/**
 * One place that tells every framer-motion animation in the app to respect the
 * operating system's "reduce motion" setting. Without it each component had to
 * call useReducedMotion itself, and most did not.
 */
export default function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}
