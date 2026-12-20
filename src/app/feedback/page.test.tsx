// @vitest-environment jsdom
import "@/test/dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render, screen } from "@testing-library/react"
import { getQuestionsForPath } from "@/lib/questions"

// A feedback draft in localStorage must only come back for the account that
// wrote it. Before the fix, the page restored a draft before it knew who was
// signed in, re-saved it with no owner, and then skipped the owner check — so
// on a shared browser the next account saw the previous account's unsent
// self-reflection. All data here is dummy.

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, back() {}, refresh() {} }),
  useSearchParams: () => new URLSearchParams(""),
}))
vi.mock("next/dynamic", () => ({ default: () => () => null }))
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { signOut: async () => ({}) } }) }))
vi.mock("@/components/Navbar", () => ({ default: () => null }))
vi.mock("@/components/KudosCard", () => ({ default: () => null }))
vi.mock("@/components/SearchableDropdown", () => ({ default: () => null }))
vi.mock("@/components/VoiceRecorderBar", () => ({ default: () => null }))
vi.mock("@/components/SelfReviewStep", () => ({ default: () => null, SelfReviewSidebar: () => null }))
vi.mock("@/components/BirthdayDialog", () => ({ default: () => null }))

const KEY = "b3-feedback-draft-v1"
const SECRET = "DUMMY-PRIVATE-SELF-REFLECTION"

const selfQuestions = getQuestionsForPath("self")
const textIndex = selfQuestions.findIndex((q) => q.type === "long_text")

function seedDraft(userId: string | null) {
  window.localStorage.setItem(
    KEY,
    JSON.stringify({
      savedAt: Date.now(),
      userId,
      deepLinkedPath: null,
      phase: "questions",
      currentQ: textIndex,
      answers: { [selfQuestions[textIndex].key]: SECRET },
      reviewAnswers: {},
      feedbackPath: "self",
      intendedPath: "self",
      stages: ["self"],
      currentStageIndex: 0,
      feedbackFor: null,
      selfFeedbackForTarget: null,
    })
  )
}

let releaseMe: () => void = () => {}

function stubFetch(meId: string) {
  const gate = new Promise<void>((resolve) => {
    releaseMe = resolve
  })
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/api/me") {
      await gate
      return {
        ok: true,
        json: async () => ({ employee: { id: meId, name: "Dummy Me", role: "full_timer", birthday: "2000-01-01" } }),
      }
    }
    return { ok: false, json: async () => null }
  })
}

/** Whatever the page stored now holds none of the other account's answers. */
function expectNoForeignDraft(meId: string) {
  const raw = window.localStorage.getItem(KEY)
  if (raw === null) return
  expect(raw).not.toContain(SECRET)
  expect(JSON.parse(raw).userId).toBe(meId)
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 30)) })

async function renderPage() {
  const { default: FeedbackPage } = await import("./page")
  render(<FeedbackPage />)
  await flush()
}

describe("feedback draft owner", () => {
  beforeEach(() => {
    expect(textIndex).toBeGreaterThanOrEqual(0)
    window.localStorage.clear()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("never shows another account's draft, before or after /api/me", async () => {
    seedDraft("emp-A")
    stubFetch("emp-B")
    await renderPage()

    // While /api/me is pending nothing is restored and the draft is untouched.
    expect(screen.queryByDisplayValue(SECRET)).toBeNull()
    expect(JSON.parse(window.localStorage.getItem(KEY)!).userId).toBe("emp-A")

    releaseMe()
    await flush()

    expect(screen.queryByDisplayValue(SECRET)).toBeNull()
    expectNoForeignDraft("emp-B")
  })

  it("drops a draft that has no owner", async () => {
    seedDraft(null)
    stubFetch("emp-B")
    await renderPage()
    releaseMe()
    await flush()

    expect(screen.queryByDisplayValue(SECRET)).toBeNull()
    expectNoForeignDraft("emp-B")
  })

  it("restores the signed-in account's own draft", async () => {
    seedDraft("emp-A")
    stubFetch("emp-A")
    await renderPage()
    releaseMe()
    await flush()

    expect(screen.getByDisplayValue(SECRET)).toBeTruthy()
    expect(JSON.parse(window.localStorage.getItem(KEY)!).userId).toBe("emp-A")
  })
})
