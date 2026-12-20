import { sortAnswersByQuestionOrder } from "./answer-order"
import { VALUES_WITH_TEXT_KEYS, formatValuesWithText } from "./insights-helpers"
import { BUILD3_VALUES } from "./questions"

type SubmissionLike = {
  id: string
  submitted_by_id: string
  feedback_for_id: string | null
  feedback_type: string
  created_at: string
}

type AnswerLike = {
  submission_id: string
  question_key: string
  question_text: string
  answer_value: string
}

/**
 * Who a submission is about, as the export shows it. Build3 and self feedback
 * have no feedback_for_id, so without this the cell is blank and those rows
 * cannot be told apart from broken peer rows.
 */
export function feedbackForLabel(
  submission: Pick<SubmissionLike, "feedback_type" | "feedback_for_id" | "submitted_by_id">,
  empMap: Map<string, string>
): string {
  if (submission.feedback_type === "build3") return "build3"
  if (submission.feedback_type === "self") {
    const name = empMap.get(submission.submitted_by_id) ?? submission.submitted_by_id
    return `${name} (self)`
  }
  if (!submission.feedback_for_id) return ""
  return empMap.get(submission.feedback_for_id) ?? submission.feedback_for_id
}

export function formatAnswerForExport(answer: Pick<AnswerLike, "question_key" | "answer_value">): string {
  return VALUES_WITH_TEXT_KEYS.has(answer.question_key)
    ? formatValuesWithText(answer.answer_value, BUILD3_VALUES)
    : answer.answer_value
}

/** Metadata columns of the per-type sheets; an answer column may never use these names. */
const RESERVED_HEADERS = ["Submitted By", "Date", "Submission ID"] as const

/**
 * One row per submission of the given type, one column per question, in the
 * order the form asks them. Submissions with no answers (abandoned forms) are
 * left out. Rows keep the order of `submissions`.
 */
export function buildFeedbackTypeRows(
  feedbackType: "build3" | "self",
  submissions: SubmissionLike[],
  answers: AnswerLike[],
  empMap: Map<string, string>
): Record<string, string>[] {
  const ofType = submissions.filter((s) => s.feedback_type === feedbackType)
  const ids = new Set(ofType.map((s) => s.id))

  const answersBySubmission = new Map<string, AnswerLike[]>()
  for (const a of answers) {
    if (!ids.has(a.submission_id)) continue
    const list = answersBySubmission.get(a.submission_id) ?? []
    list.push(a)
    answersBySubmission.set(a.submission_id, list)
  }

  // Column per question key, headed by the question text. Two keys with the
  // same text (a retired and a current version) get the key appended so
  // neither column overwrites the other.
  const firstByKey = new Map<string, AnswerLike>()
  for (const list of Array.from(answersBySubmission.values())) {
    for (const a of list) if (!firstByKey.has(a.question_key)) firstByKey.set(a.question_key, a)
  }
  const orderedKeys = sortAnswersByQuestionOrder(feedbackType, Array.from(firstByKey.values())).map(
    (a) => a.question_key
  )
  const textCounts = new Map<string, number>()
  for (const key of orderedKeys) {
    const text = firstByKey.get(key)!.question_text || key
    textCounts.set(text, (textCounts.get(text) ?? 0) + 1)
  }
  // question_text comes from the submitter's request, so it can equal a
  // metadata column. Without this guard an answer headed "Submitted By" wrote
  // into that column: it blanked the author on every row of the sheet and put
  // a chosen name on the attacker's own row. Reserved names and any header
  // already taken get the key appended until the header is unique.
  const used = new Set<string>(RESERVED_HEADERS)
  const headerByKey = new Map<string, string>()
  for (const key of orderedKeys) {
    const text = firstByKey.get(key)!.question_text || key
    let header = (textCounts.get(text) ?? 0) > 1 || used.has(text) ? `${text} [${key}]` : text
    while (used.has(header)) header = `${header} [${key}]`
    used.add(header)
    headerByKey.set(key, header)
  }

  const rows: Record<string, string>[] = []
  for (const s of ofType) {
    const list = answersBySubmission.get(s.id)
    if (!list || list.length === 0) continue
    const row: Record<string, string> = {
      "Submitted By": empMap.get(s.submitted_by_id) ?? s.submitted_by_id,
      Date: new Date(s.created_at).toLocaleDateString(),
    }
    for (const key of orderedKeys) row[headerByKey.get(key)!] = ""
    for (const a of list) row[headerByKey.get(a.question_key)!] = formatAnswerForExport(a)
    row["Submission ID"] = s.id
    rows.push(row)
  }
  return rows
}
