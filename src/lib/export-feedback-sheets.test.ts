import { describe, expect, it } from "vitest"
import { buildFeedbackTypeRows, feedbackForLabel } from "./export-feedback-sheets"

const empMap = new Map([
  ["u1", "Arjun T"],
  ["u2", "Varun Chawla"],
])

const submissions = [
  { id: "s1", submitted_by_id: "u1", feedback_for_id: null, feedback_type: "build3", created_at: "2026-12-01T10:00:00Z" },
  { id: "s2", submitted_by_id: "u2", feedback_for_id: null, feedback_type: "self", created_at: "2026-12-02T10:00:00Z" },
  { id: "s3", submitted_by_id: "u1", feedback_for_id: "u2", feedback_type: "full_timer", created_at: "2026-12-03T10:00:00Z" },
  { id: "s4", submitted_by_id: "u2", feedback_for_id: null, feedback_type: "build3", created_at: "2026-12-04T10:00:00Z" },
]

const answers = [
  // Stored out of form order on purpose.
  { submission_id: "s1", question_key: "trust_battery", question_text: "Trust battery", answer_value: "80" },
  { submission_id: "s1", question_key: "nps_score", question_text: "NPS", answer_value: "9" },
  { submission_id: "s2", question_key: "proud_contribution", question_text: "Proudest work", answer_value: "shipped pulse" },
  { submission_id: "s3", question_key: "trust_battery", question_text: "Trust battery", answer_value: "70" },
  // s4 has no answers: an abandoned form.
]

describe("feedbackForLabel", () => {
  it("labels build3, self and peer feedback", () => {
    expect(feedbackForLabel(submissions[0], empMap)).toBe("build3")
    expect(feedbackForLabel(submissions[1], empMap)).toBe("Varun Chawla (self)")
    expect(feedbackForLabel(submissions[2], empMap)).toBe("Varun Chawla")
  })
})

describe("buildFeedbackTypeRows", () => {
  it("builds one row per build3 submission with questions in form order", () => {
    const rows = buildFeedbackTypeRows("build3", submissions, answers, empMap)
    expect(rows).toHaveLength(1)
    expect(Object.keys(rows[0])).toEqual(["Submitted By", "Date", "NPS", "Trust battery", "Submission ID"])
    expect(rows[0]["Submitted By"]).toBe("Arjun T")
    expect(rows[0]["NPS"]).toBe("9")
    expect(rows[0]["Trust battery"]).toBe("80")
  })

  it("keeps self feedback separate from build3 and peer feedback", () => {
    const rows = buildFeedbackTypeRows("self", submissions, answers, empMap)
    expect(rows).toHaveLength(1)
    expect(rows[0]["Submitted By"]).toBe("Varun Chawla")
    expect(rows[0]["Proudest work"]).toBe("shipped pulse")
    expect(rows[0]).not.toHaveProperty("Trust battery")
  })

  it("gives duplicate question texts their own columns", () => {
    const dup = [
      { submission_id: "s1", question_key: "nps_score", question_text: "Score", answer_value: "9" },
      { submission_id: "s1", question_key: "trust_battery", question_text: "Score", answer_value: "80" },
    ]
    const [row] = buildFeedbackTypeRows("build3", submissions, dup, empMap)
    expect(row["Score [nps_score]"]).toBe("9")
    expect(row["Score [trust_battery]"]).toBe("80")
  })

  // question_text comes from the submitter's request. One answer headed
  // "Submitted By" used to blank the author on every row and forge its own.
  it("never lets an answer header overwrite a metadata column", () => {
    const subs = [
      { id: "s1", submitted_by_id: "u1", feedback_for_id: null, feedback_type: "build3", created_at: "2026-12-01T10:00:00Z" },
      { id: "s4", submitted_by_id: "u2", feedback_for_id: null, feedback_type: "build3", created_at: "2026-12-04T10:00:00Z" },
    ]
    const injected = [
      { submission_id: "s1", question_key: "nps_score", question_text: "NPS", answer_value: "9" },
      { submission_id: "s4", question_key: "nps_score", question_text: "NPS", answer_value: "7" },
      { submission_id: "s4", question_key: "x_author", question_text: "Submitted By", answer_value: "Someone Else" },
      { submission_id: "s4", question_key: "x_date", question_text: "Date", answer_value: "01/01/1999" },
      { submission_id: "s4", question_key: "x_id", question_text: "Submission ID", answer_value: "fake" },
    ]
    const rows = buildFeedbackTypeRows("build3", subs, injected, empMap)
    expect(rows.map((r) => r["Submitted By"])).toEqual(["Arjun T", "Varun Chawla"])
    expect(rows.map((r) => r["Submission ID"])).toEqual(["s1", "s4"])
    expect(rows[1]["Date"]).not.toBe("01/01/1999")
    expect(rows[1]["Submitted By [x_author]"]).toBe("Someone Else")
    expect(rows[1]["Date [x_date]"]).toBe("01/01/1999")
    expect(rows[1]["Submission ID [x_id]"]).toBe("fake")
  })
})
