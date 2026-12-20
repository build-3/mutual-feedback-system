import { FeedbackSubmission, FeedbackAnswer } from '@/lib/types'

/**
 * Wire types for GET /api/insights/data. These describe what the server
 * actually sends (see buildInsightsPayload in src/lib/server/fetch-dashboard-data.ts),
 * so components can take the payload without casts.
 */

export interface SubmissionWithDetails {
  submission: FeedbackSubmission
  submitterName: string
  answers: FeedbackAnswer[]
}

export interface NumericMetric {
  key: string
  values: number[]
  avg: number
  count: number
}

export interface GivenFeedbackSummaryItem {
  employeeId: string | null
  employeeName: string
  date: string
  submissionId: string
}

export interface NpsBreakdown {
  promoters: number
  passives: number
  detractors: number
  npsScore: number | null
  promoterNames: string[]
  passiveNames: string[]
  detractorNames: string[]
}

export interface ContributionAttribution {
  /** map of contribution level label -> list of { rater, target } */
  byLevel: Record<string, Array<{ raterName: string; targetName: string }>>
}

export interface EmployeeMetrics {
  employeeId: string
  employeeName: string
  receivedSubmissions: SubmissionWithDetails[]
  givenSubmissions: SubmissionWithDetails[]
  selfSubmissions: SubmissionWithDetails[]
  metrics: Record<string, NumericMetric>
  contributionCounts: Record<string, number>
  contributionRaters: Record<string, string[]>
  archetypeCounts: Record<string, number>
  lastFeedbackDate: string | null
  givenFeedbackSummary: GivenFeedbackSummaryItem[]
  scoreTimeline: Record<string, { date: string; value: number }[]>
  textFeedbackGrouped: Record<string, string[]>
}

export interface OrgMetrics {
  totalEmployees: number
  totalSubmissions: number
  totalInterns: number
  totalFullTimers: number
  avgTrustBattery: number | null
  avgPurposeAlignment: number | null
  avgRecommendRating: number | null
  avgNps: number | null
  contributionDistribution: Record<string, number>
  archetypeDistribution: Record<string, number>
  feedbackByType: Record<string, number>
  employeesWithFeedback: number
  employeesWithoutFeedback: number
  recentActivity: SubmissionWithDetails[]
  tealAvg: { selfManagement: number | null; wholeness: number | null; purpose: number | null }
  npsBreakdown: NpsBreakdown
  scoreDistributions: Record<string, number[]>
  avgMetricsMap: Record<string, number>
  participationByEmployee: Record<string, number>
  /** An array on the wire (JSON has no Set). */
  employeeIdsWithFeedback: string[]
  valueStrengthCounts: Record<string, number>
  valueImprovementCounts: Record<string, number>
  /** Not sent by the server today; OrgOverview treats it as empty. */
  contributionAttribution?: ContributionAttribution
}

/** An empty org picture, used before the first payload arrives. */
export function emptyOrgMetrics(totalEmployees: number): OrgMetrics {
  return {
    totalEmployees,
    totalSubmissions: 0,
    totalInterns: 0,
    totalFullTimers: 0,
    avgTrustBattery: null,
    avgPurposeAlignment: null,
    avgRecommendRating: null,
    avgNps: null,
    contributionDistribution: {},
    archetypeDistribution: {},
    feedbackByType: {},
    employeesWithFeedback: 0,
    employeesWithoutFeedback: totalEmployees,
    recentActivity: [],
    tealAvg: { selfManagement: null, wholeness: null, purpose: null },
    npsBreakdown: { promoters: 0, passives: 0, detractors: 0, npsScore: null, promoterNames: [], passiveNames: [], detractorNames: [] },
    scoreDistributions: {},
    avgMetricsMap: {},
    participationByEmployee: {},
    employeeIdsWithFeedback: [],
    valueStrengthCounts: {},
    valueImprovementCounts: {},
  }
}
