/**
 * Route-level loading screens. Server-safe (no hooks), so loading.tsx files can
 * render it while the page's client bundle and data arrive. Each variant mirrors
 * the real page's layout, so the swap to real content does not jump.
 */

type Variant = "dashboard" | "form" | "list"

function NavSkeleton() {
  return (
    <div className="chrome-surface sticky top-0 z-50 border-b border-line/70">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2 sm:px-6 sm:py-3">
        <div className="flex items-center gap-3">
          <div className="skeleton h-10 w-10 rounded-full sm:h-11 sm:w-11" />
          <div className="skeleton hidden h-5 w-16 rounded-full sm:block" />
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-10 w-24 rounded-full" style={{ animationDelay: `${i * 60}ms` }} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Message({ children }: { children: string }) {
  return (
    <div className="mt-8 flex items-center justify-center gap-2.5 text-sm text-muted">
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full rounded-full bg-brand-sky opacity-70 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-sky" />
      </span>
      {children}
    </div>
  )
}

export default function PageSkeleton({
  variant = "list",
  message = "loading…",
}: {
  variant?: Variant
  message?: string
}) {
  return (
    <div className="min-h-screen" aria-busy="true" aria-label={message}>
      <NavSkeleton />
      {variant === "form" ? (
        <div className="mx-auto flex max-w-2xl flex-col px-4 pt-10 sm:pt-16 animate-fade-in">
          <div className="skeleton mx-auto h-1.5 w-full max-w-md rounded-full" />
          <div className="skeleton mt-10 h-4 w-24 rounded-full" />
          <div className="skeleton mt-4 h-10 w-4/5 rounded-2xl" />
          <div className="skeleton mt-3 h-5 w-3/5 rounded-2xl" />
          <div className="mt-8 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-14 rounded-[22px]" style={{ animationDelay: `${i * 90}ms` }} />
            ))}
          </div>
          <Message>{message}</Message>
        </div>
      ) : (
        <div className="mx-auto max-w-5xl px-3 pt-3 sm:px-6 sm:pt-8 animate-fade-in">
          <div className="skeleton mb-3 h-4 w-20 rounded-full" />
          <div className="skeleton mb-2 h-10 w-64 rounded-2xl" />
          <div className="skeleton mb-6 h-5 w-80 max-w-full rounded-2xl" />
          {variant === "dashboard" ? (
            <>
              <div className="mb-5 flex flex-wrap items-center gap-3 border-b border-line pb-4">
                <div className="skeleton h-10 w-32 rounded-full" />
                <div className="skeleton h-10 w-56 rounded-full sm:ml-auto" />
                <div className="skeleton h-10 w-44 rounded-full" />
              </div>
              <div className="space-y-4">
                <div className="skeleton h-40 rounded-3xl" />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="skeleton h-20 rounded-2xl" style={{ animationDelay: `${i * 90}ms` }} />
                  ))}
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="skeleton h-64 rounded-3xl" />
                  <div className="skeleton h-64 rounded-3xl" />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-20 rounded-[22px]" style={{ animationDelay: `${i * 90}ms` }} />
              ))}
            </div>
          )}
          <Message>{message}</Message>
        </div>
      )}
    </div>
  )
}
