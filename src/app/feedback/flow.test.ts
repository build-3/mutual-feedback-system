// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { DRAFT_KEY, DRAFT_TTL_MS, clearDraft, nextButtonLabel, readDraft } from "./flow"

describe("nextButtonLabel", () => {
  it("prefers the voice recorder state", () => {
    expect(nextButtonLabel({ voiceState: "recording", isLastQuestion: true, hasLaterStage: false })).toBe("finish recording")
    expect(nextButtonLabel({ voiceState: "transcribing", isLastQuestion: false, hasLaterStage: false })).toBe("transcribing...")
  })

  it("says send it on the last question of the last stage", () => {
    expect(nextButtonLabel({ voiceState: "idle", isLastQuestion: true, hasLaterStage: false })).toBe("send it")
  })

  it("says next step on the last question when a stage follows", () => {
    expect(nextButtonLabel({ voiceState: "idle", isLastQuestion: true, hasLaterStage: true })).toBe("next step")
  })

  it("says keep going otherwise", () => {
    expect(nextButtonLabel({ voiceState: "idle", isLastQuestion: false, hasLaterStage: true })).toBe("keep going")
  })
})

describe("draft storage", () => {
  afterEach(() => {
    window.localStorage.clear()
    vi.useRealTimers()
  })

  it("returns null when there is no draft or it is not valid JSON", () => {
    expect(readDraft()).toBeNull()
    window.localStorage.setItem(DRAFT_KEY, "{nope")
    expect(readDraft()).toBeNull()
  })

  it("returns a fresh draft", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), phase: "questions" }))
    expect(readDraft()?.phase).toBe("questions")
  })

  it("drops and deletes a draft older than the TTL", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now() - DRAFT_TTL_MS - 1, phase: "questions" }))
    expect(readDraft()).toBeNull()
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it("clearDraft removes it", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now() }))
    clearDraft()
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull()
  })
})
