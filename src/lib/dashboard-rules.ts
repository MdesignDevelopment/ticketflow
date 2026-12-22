/**
 * Business rules of the "Actions Required" dashboard. All durations are business days
 * (Monday–Friday; Belgian public holidays are excluded). Tune here, nowhere else.
 */
export const RULES = {
  /** Active tickets (not started / in progress) older than this are flagged. */
  oldTicketDays: 3,
  /** An on-hold ticket needs a reminder to the partner once it has waited this long. */
  reminderAfterDays: 3,
  /** "Back from L2": left Escalated to L2 within this many business days. */
  backFromL2Days: 2,
  /** A solved ticket can be reopened for this many business days after its actual end (as the confirmation email promises). */
  reopenWindowDays: 3,
  /** Service promise in the confirmation email: respond / resolve within this many business days. Trends measures against it. */
  promiseDays: 3,
  /** An engineer with this many open tickets or more is on high load. */
  highLoadAt: 5,
  /** L2 flow window (calendar weeks) for the "escalated vs returned" figures and alert. */
  l2FlowWeeks: 4,
  /** Alert when escalations exceed returns by at least this many over the flow window. */
  l2NetGrowthAlertAt: 5,
  /** Upper edges of the L2 age buckets: 0–5, 6–20, 21–60, 61+ business days. */
  l2AgeEdges: [5, 20, 60],
  /** Topics shown in the L2 topic chart before folding the rest into "Other". */
  l2TopTopics: 6,
} as const

/** Statuses that count as open work. */
export const OPEN_STATUSES = ['NOT_YET_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'ESCALATED_TO_L2', 'REOPENED'] as const
/** Statuses the team is actively working (not waiting on someone else). */
export const ACTIVE_STATUSES = ['NOT_YET_STARTED', 'IN_PROGRESS', 'REOPENED'] as const
export const DONE_STATUSES = ['DONE', 'DONE_BY_L2'] as const
