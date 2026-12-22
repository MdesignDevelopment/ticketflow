// Shapes of /api/admin/general: the General tab of the internal dashboard.

/** One calendar month of the whole ticket history; the current month is `partial`. */
export interface MonthFlow {
  /** yyyy-mm */
  month: string
  partial: boolean
  /** Belgian business days in the whole month. */
  businessDays: number
  /** Business days up to today (the whole month once it is over). */
  businessDaysElapsed: number
  /** Tickets received (started) in the month. */
  received: number
  /** Tickets resolved (DONE or DONE_BY_L2) in the month, by their end date. */
  resolved: number
  /** Of those, resolved by L2 (DONE_BY_L2). */
  resolvedL2: number
  /** Tickets escalated to L2, by the month they started (as the Escalations tab counts them). */
  escalated: number
  /** Resolved in the month with business days known (outliers left out): the base of `withinPromise`. */
  timed: number
  /** Of `timed`, resolved within the promise. */
  withinPromise: number
  /** Received in the month that the user could solve with docs that already existed. */
  avoidable: number
  /** Open tickets at the end of the month (today, for the current month). */
  backlogEnd: number
}

/** A subcontractor's tickets and escalations over the last six complete months (spellings merged). */
export interface SubcoEscalations { name: string; total: number; escalated: number }

/** Where the tickets received in the period are now. */
export interface TicketFlow {
  received: number
  /** Resolved by L1 (DONE). */
  solvedL1: number
  /** Escalated to L2 (ESCALATED_TO_L2 or DONE_BY_L2). */
  sentL2: number
  solvedL2: number
  waitingL2: number
  /** Not resolved and never escalated. */
  openL1: number
}

/** One month of a subcontractor's or design partner's tickets (only months with tickets). */
export interface PartyMonth {
  month: string
  /** Received, by start month. */
  received: number
  /** Of those, escalated to L2. */
  escalated: number
  /** Resolved in the month with business days known (outliers left out), by end month. */
  timed: number
  withinPromise: number
}

/** A subcontractor or design partner over the whole history, spellings merged. */
export interface Party {
  kind: 'subcontractor' | 'partner'
  name: string
  /** Raw spellings, for ticket-list links. */
  variants: string[]
  months: PartyMonth[]
  /** Open now (not resolved). */
  openNow: number
  /** Waiting at L2 now (ESCALATED_TO_L2). */
  waitingL2: number
}

export interface GeneralData {
  /** yyyy-mm-dd, Brussels. */
  today: string
  promiseDays: number
  /** Every month from the first ticket to the current one, oldest first. */
  months: MonthFlow[]
  flow: TicketFlow
  /** Open tickets now. */
  backlogNow: number
  /** The last six complete months, most escalations first. */
  subcos: SubcoEscalations[]
  /** Every known subcontractor and design partner (ADMIN only; empty for other roles). */
  parties: Party[]
}
