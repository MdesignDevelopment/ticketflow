// Shapes of the data the internal dashboard receives from page.tsx and /api/admin/*.

export interface PerfKpis {
  totalTickets: number; avgTicketsPerWeek: number; avgDaysToClose: number
  cat1Count: number; cat2Count: number; cat3Count: number
  cat1AvgDays: number; cat2AvgDays: number; cat3AvgDays: number
}
export interface WeekPoint { label: string; week: number; year: number; cat1: number; cat2: number; cat3: number; total: number }
/** One ISO week (Monday start); `partial` when the period cuts it or it is still running. */
export interface PerfWeek {
  year: number; week: number; label: string
  /** yyyy-mm-dd */
  monday: string
  cat1: number; cat2: number; cat3: number
  /** No category set. */
  other: number
  total: number
  partial: boolean
}
export interface PerfCategory {
  /** null: tickets without a category. */
  category: string | null
  label: string
  /** Received in the period. */
  tickets: number
  /** Of those, closed (DONE or DONE_BY_L2) with an end date. */
  closed: number
  /** Calendar days, closed tickets, one decimal; 0 when none closed. */
  avgDays: number
  /** Business days, closed tickets without outliers, the median. */
  medianBusinessDays: number | null
  /** Share of those closed within the promise (business days), one decimal. */
  withinPromisePct: number | null
}
export interface PerfData {
  kpis: PerfKpis
  /** Same weeks as `weeks`, older shape. */
  byWeek: WeekPoint[]
  /** Every week of the period from the first ticket, empty weeks included, oldest first. */
  weeks: PerfWeek[]
  /** Categories 1–3, then "No category" when any ticket has none. */
  byCategory: PerfCategory[]
  /** The service promise, in business days. */
  promiseDays: number
}

export interface EscKpis {
  totalEscalated: number; stillOpen: number; resolvedByL2: number
  avgDaysToClose: number; escalationRate: number; totalInPeriod: number
}
/** One subcontractor; spellings of the same name are merged and listed in `variants` (raw values). */
export interface EscSubco { name: string; variants: string[]; escalated: number; total: number; pct: number }
/** One month: escalated by the month the ticket started, resolved by the month L2 closed it. */
export interface EscMonth { month: string; escalated: number; resolved: number; partial: boolean }
export interface EscData {
  kpis: EscKpis
  /** Every month of the period, oldest first (yyyy-mm). */
  monthly: EscMonth[]
  /** Sorted by escalations, most first. */
  bySubcontractor: EscSubco[]
  /** Subcontractors stored under more than one spelling, and how many. */
  duplicateSubcontractors: { name: string; spellings: number }[]
  /** Always the five buckets, fastest first. */
  resolutionBuckets: { range: string; count: number; sort: number }[]
}

export interface SubcoStat {
  name: string; total: number; done: number; donePct: number
  escalated: number; escalationPct: number; avgDays: number
}
export interface PartnerStat { name: string; total: number; done: number; donePct: number; avgDays: number }
export interface PartnerKpis {
  totalSubcos: number; totalDesignPartners: number
  topSubco: string; topSubcoCount: number; avgTicketsPerSubco: number
}
export interface PartnerData {
  kpis: PartnerKpis
  bySubcontractor: SubcoStat[]
  byDesignPartner: PartnerStat[]
  /** One row per raw (subcontractor, design partner) spelling pair; `escalated` counts ESCALATED_TO_L2 and DONE_BY_L2. */
  matrix: { subco: string; designPartner: string; count: number; escalated: number }[]
}

export interface EngineerStat {
  id: string; name: string
  /** ADMIN only. */
  email?: string
  total: number; done: number
  /** Not done yet: total − done. */
  open: number
  /** Rounded to whole percents. */
  donePct: number
  escalated: number; escalationPct: number
  /** Average calendar days from start to resolution, one decimal; 0 when nothing was resolved with a date. */
  avgDays: number
  /** Resolved tickets with an end date: the tickets avgDays is computed over. */
  resolvedWithDays: number
  cat1: number; cat2: number; cat3: number
  onHold: number; ongoing: number; notStarted: number; waitingL2: number
}
export interface EngineerKpis {
  activeEngineers: number; avgTicketsPerEngineer: number
  topByVolume: string; topByVolumeCount: number
  topByCompletion: string; topCompletionPct: number
  teamAvgDays: number; teamAvgDonePct: number; teamAvgEscPct: number
}
/** Engineers only, weighted by tickets (one decimal). */
export interface EngineerTeam {
  engineers: number; total: number; done: number; open: number; escalated: number
  donePct: number; escalationPct: number; avgDays: number
}
export interface EngineerData {
  kpis: EngineerKpis
  team: EngineerTeam
  /** Engineers (accounts with an engineer prefix), most tickets first. */
  byEngineer: EngineerStat[]
  /** Other accounts holding tickets (the Admin account, say): left out of team figures. */
  others: EngineerStat[]
}

