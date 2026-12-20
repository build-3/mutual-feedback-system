import { afterEach } from "vitest"
import { cleanup } from "@testing-library/react"

/**
 * Shared setup for component tests (files marked `@vitest-environment jsdom`).
 * Import it first in a .test.tsx file.
 */
afterEach(() => cleanup())

// jsdom has no matchMedia; framer-motion and OrbLoader read it.
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// jsdom has no canvas backend and logs an error on getContext. Return null,
// the same as a browser without 2D canvas; OrbLoader then draws nothing.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"]
}
