/** Serialisable contract of the L2 escalations section (ISO strings and numbers only). */

export interface IdCount {
  count: number
  ticketIds: string[]
}

/** One week of the trend. `open`, `escalated` and `returned` are null when the week is unavailable (before the history starts). */
export interface L2WeekPoint {
  /** ISO week id, e.g. 2026-W50. */
  id: string
  /** yyyy-mm-dd of the Monday. */
  monday: string
  friday: string
  /** True for the current week: its cut-off is now, not Friday. */
  partial: boolean
  available: boolean
  /** Open at L2 at the week's cut-off (Friday 23:59 Brussels, or now for the partial week). */
  open: IdCount | null
  escalated: IdCount | null
  returned: IdCount | null
}

export interface L2Compare {
  current: IdCount | null
  previous: IdCount | null
}

/** An average of business days at L2. `average` is null when no ticket could be counted. */
export interface L2AverageFigure {
  average: number | null
  counted: number
  /** Tickets/returns left out because their escalation date is unknown. */
  excluded: number
  ticketIds: string[]
}

export type L2BucketKey = 'short' | 'mid' | 'long'

export interface L2AgeBucket extends IdCount {
  key: L2BucketKey
  label: string
}

export interface L2OldestRow {
  id: string
  ticketNumber: string
  partner: string
  /** Reason in words ("Not set" when empty). */
  reason: string
  topic: string | null
  /** Business days at L2; a lower bound when `sinceKnown` is false. */
  ageDays: number
  sinceKnown: boolean
  /** ISO instant of the escalation; null when unknown. */
  since: string | null
  jiraUrl: string | null
}

export interface L2Breakdown extends IdCount {
  label: string
}

export interface L2Data {
  /** ISO instant. */
  generatedAt: string
  /** ISO instant of the first status-history row; null when there is no history at all. */
  historyStart: string | null
  /** Selected period and the previous one of equal length, inclusive yyyy-mm-dd. */
  period: { from: string; to: string; prevFrom: string; prevTo: string }
  /** Age edges in business days (settings). */
  edges: { short: number; long: number }
  headline: {
    open: L2Compare
    escalated: L2Compare
    returned: L2Compare
    avgReturned: { current: L2AverageFigure; previous: L2AverageFigure }
  }
  /** Oldest first, `trendWeeks` entries, the last one being the current week. */
  weeks: L2WeekPoint[]
  age: {
    buckets: L2AgeBucket[]
    /** Up to 20, oldest first. */
    oldest: L2OldestRow[]
    unknownSince: number
  }
  byReason: L2Breakdown[]
  /** Top 7 topics, then "Other topics" when more, then "No topic" when any ticket has none. */
  byTopic: L2Breakdown[]
  avgOpen: L2AverageFigure
}
