import OrbLoader from "@/components/ui/OrbLoader"

/**
 * The loading screen: the dotted orb centred in the content area with one short
 * line under it. Both fade in only after ~0.2s, so quick navigations never
 * flash it. Server-safe, so loading.tsx files can render it directly.
 *
 * fullScreen: fills the viewport (route loading.tsx, before any chrome exists).
 * Otherwise it fills the content area under an already-rendered Navbar.
 */
export default function PageLoader({
  message = "loading…",
  fullScreen = false,
}: {
  message?: string
  fullScreen?: boolean
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`page-loader flex flex-col items-center justify-center gap-5 px-6 ${
        fullScreen ? "min-h-screen" : "min-h-[min(64vh,560px)]"
      }`}
    >
      <OrbLoader size={84} />
      <p className="page-loader-label text-sm font-medium tracking-[0.02em] text-muted">{message}</p>
    </div>
  )
}

/** Small orb plus a short line, in a row. For a section that loads inside an already-rendered page. */
export function InlineLoader({ message, size = 32 }: { message: string; size?: number }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3">
      <OrbLoader size={size} />
      <span className="page-loader-label text-sm text-muted">{message}</span>
    </div>
  )
}
