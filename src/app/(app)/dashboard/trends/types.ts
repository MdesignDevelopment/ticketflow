/**
 * Contract between the Trends loader (getTrendsData.ts, server) and its view (TrendsView.tsx).
 * Team-wide business view, shown to admins, engineers and extern users: no engineer names in here
 * (engineer performance lives in the admin Internal dashboard). Everything is serialisable.
 *
 * Population: tickets with isValidTicket = true and archivedAt = null. Outliers (isOutlier) are
 * excluded from resolution-time figures only.
 * - "Received in a period": startDate within the period (Brussels days, inclusive).
 * - "Resolved in a period": status DONE or DONE_BY_L2 and actualEnd within the period.
 * - Resolution time: business days (Mon–Fri) from startDate to actualEnd (businessDaysSince).
 * - "Within promise": resolution time <= the first-reply promise (Settings).
 * - Escalated: status ESCALATED_TO_L2 or DONE_BY_L2.
 * - Issue topics: issueTopic can hold several topics joined by ", "; each one counts.
 * - Avoidable: canUserSolve YES (or PARTIALLY) AND documentationStatus ALREADY_EXISTS
 *   ("the user could have solved it with documentation that already existed").
 */
import type { ResolvedTrendPeriod } from '@/lib/trend-periods'

/** A figure for the current period and the comparison period (null when there's no comparison or no data then). */
export interface Compared {
  current: number
  previous: number | null
}

/** A rate in percent (0–100, one decimal), with the count it's based on. */
export interface Rate {
  pct: number | null
  /** Numerator / denominator, e.g. 3278 of 3643. */
  count: number
  of: number
}

export interface ComparedRate {
  current: Rate
  previous: Rate | null
}

export interface MonthPoint {
  /** yyyy-mm */
  month: string
  /** "Jan 26" */
  label: string
  /** True for the current, unfinished month. */
  partial: boolean
}

// ─── 1. Are we keeping our promise? ──────────────────────────────────────────
export interface PromiseSection {
  promiseDays: number
  /** Resolved in the period within the promise. */
  withinPromise: ComparedRate
  /** Business days, of tickets resolved in the period (outliers excluded). */
  medianDays: Compared
  /** 90th percentile: "1 ticket in 10 takes longer than this". */
  p90Days: Compared
  /** Received in the period that were escalated to L2. */
  escalated: ComparedRate
  /** Median business days of DONE_BY_L2 tickets resolved in the period; null when none. */
  l2MedianDays: number | null
  /** Per month of the period: rate within promise (of tickets resolved that month) and how many resolved. */
  monthly: (MonthPoint & { withinPromisePct: number | null; resolved: number })[]
  /** Per category (Category 1/2/3) in the period. */
  byCategory: { category: string; label: string; resolved: number; withinPromisePct: number | null; medianDays: number | null }[]
}

// ─── 2. How much demand, and is it growing? ──────────────────────────────────
export interface DemandSection {
  received: Compared
  resolved: Compared
  /** Average received per month over the period's months (partial month counted pro rata by business days elapsed). */
  perMonth: Compared
  /** Open tickets now (any open status). */
  openNow: number
  /** Per month: received, resolved, open at month end (started on or before the month end and not resolved by then). */
  monthly: (MonthPoint & { received: number; resolved: number; openAtEnd: number })[]
}

// ─── 3. Where does demand come from? ─────────────────────────────────────────
export interface PartnerRow {
  partner: string
  received: Compared
  /** Share of all tickets received in the period, %. */
  sharePct: number
  /** Avoidable tickets of this partner received in the period, and their rate. */
  avoidable: number
  avoidablePct: number | null
  /** Of this partner's tickets resolved in the period. */
  withinPromisePct: number | null
}
export interface TopicRow {
  topic: string
  received: Compared
  sharePct: number
  /** The partner sending most of this topic, and its share of the topic, %. */
  topPartner: { partner: string; pct: number } | null
  /** Avoidable tickets of this topic received in the period (exact, for every topic), and their rate. */
  avoidable: number
  avoidablePct: number | null
}
export interface SourcesSection {
  /** Top 10 design partners by received; the rest folded into "Other partners" (last, only if > 0). */
  partners: PartnerRow[]
  /** Top 12 issue topics by received; tickets without a topic as "No topic" (last) if any. */
  topics: TopicRow[]
  /** Marlin vs Comsof in the period. */
  issueTypes: { type: string; label: string; count: number }[]
}

// ─── 4. How much could be avoided? ───────────────────────────────────────────
export interface AvoidableSection {
  /** Received in the period the user could have solved (canUserSolve YES/PARTIALLY). */
  userCouldSolve: ComparedRate
  /** Received in the period whose answer was already documented (documentationStatus ALREADY_EXISTS). */
  alreadyDocumented: ComparedRate
  /** Both: could solve AND already documented. The headline "avoidable" figure. */
  avoidable: ComparedRate
  /** Documentation work from tickets received in the period: still to write (WILL_CREATE) vs written (CREATED). */
  docsToWrite: number
  docsWritten: number
  /** Per month of the period: avoidable %. */
  monthly: (MonthPoint & { avoidablePct: number | null; received: number })[]
  /** The two topics (of all topics, not only those listed) with the most avoidable tickets: the doc pages that pay off first. */
  docPriorities: { topic: string; avoidable: number; avoidablePct: number | null }[]
}

export interface TrendsData {
  generatedAt: string
  period: ResolvedTrendPeriod
  /** yyyy-mm of the first ticket ever (for 'all'), and whether the comparison period has any data. */
  firstMonth: string
  hasComparison: boolean
  promise: PromiseSection
  demand: DemandSection
  sources: SourcesSection
  avoidable: AvoidableSection
}
