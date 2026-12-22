/**
 * Calculation engine for the weekly report figures. PURE: takes already-loaded tickets and status history.
 *
 * Population (decided by the product owner): valid, non-archived tickets (the loader filters). Outliers are
 * left out of resolution-time averages only.
 *
 * - Event day: the Brussels day of `effectiveStart(instant)`, so an event on a weekend or a holiday belongs to
 *   the next business day (and next week). Used for received and solved events, for weeks and day ranges.
 * - Received instant: `receivedAt ?? createdAt` (the loader coalesces it into `FigureTicket.receivedAt`).
 * - Solve event: a status change to DONE / DONE_BY_L2 from a status that is not DONE / DONE_BY_L2. A ticket
 *   currently done with no such change has one solve event at the end of its `actualEnd` day.
 * - Received in R: tickets whose received event day is in R. Solved in R: distinct tickets with at least one
 *   solve event whose event day is in R.
 * - Completion = solved / received (percent, 1 decimal, may exceed 100, null when nothing was received).
 * - Resolution time of a solve event: business days from received to solve, minus the business days spent
 *   On hold / Escalated to L2 in between, floored at 0. Needs complete history (received >= historyStart).
 * - Open backlog at T: tickets received by T whose reconstructed status at T is open.
 *
 * Every count carries the ticket ids behind it, for the drill-down.
 */
import {
  brusselsEndOfDay, businessDaysBetween, effectiveStart, weekOf, weeksEndingWith, type Week,
} from '@/lib/be-calendar'
import { brusselsYmd, type DayRange } from '@/lib/time-frames'
import { businessDaysInStatuses, statusAtInstant, type StatusChange } from '@/lib/status-history'

export interface FigureTicket {
  id: string
  /** `receivedAt ?? createdAt`. */
  receivedAt: Date
  status: string
  actualEnd: Date | null
  isOutlier: boolean
  /** `field = 'status'` history rows of this ticket (any order). */
  statusRows: StatusChange[]
}

export interface Counted { count: number; ids: string[] }

export interface ResolutionFigure {
  /** Mean business days, one decimal; null when no solve event could be measured. */
  avg: number | null
  /** Solve events measured. */
  count: number
  /** Solve events left out because the ticket was received before the history began. */
  excluded: number
  /** Solve events left out because the ticket is an outlier. */
  outliers: number
  /** Distinct tickets behind `count`. */
  ids: string[]
  excludedIds: string[]
  outlierIds: string[]
}

export interface PeriodFigures {
  range: DayRange
  received: Counted
  solved: Counted
  completionPct: number | null
  resolution: ResolutionFigure
}

export interface WeekPoint {
  week: { id: string; monday: string; friday: string }
  /** The week is still running: its backlog is taken at `now`, not at Friday's end. */
  partial: boolean
  received: Counted
  solved: Counted
  completionPct: number | null
  avgResolution: ResolutionFigure
  /** `count` is null when the cut-off is before the start of the history. */
  backlog: { count: number | null; ids: string[] }
}

export interface CompletionSplit {
  /** ISO instant at which the status of each ticket was read. */
  cutoff: string
  solved: Counted
  atL2: Counted
  onHold: Counted
  notStarted: Counted
  inProgress: Counted
}

const DONE = new Set(['DONE', 'DONE_BY_L2'])
const OPEN = new Set(['NOT_YET_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'ESCALATED_TO_L2', 'REOPENED'])
const PAUSED = new Set(['ON_HOLD', 'ESCALATED_TO_L2'])

const round1 = (n: number) => Math.round(n * 10) / 10
const pct = (solved: number, received: number) => (received ? round1((solved / received) * 100) : null)
const counted = (ids: Iterable<string>): Counted => { const a = [...ids]; return { count: a.length, ids: a } }

const inRange = (day: string, r: DayRange) => (!r.from || day >= r.from) && (!r.to || day <= r.to)
/** The Brussels day an event belongs to (weekends and holidays roll to the next business day). */
// Memoised: the same instants are looked up once per period/week (tens of thousands of calls per report).
const eventDayCache = new Map<number, string>()
export const eventDay = (at: Date): string => {
  const key = at.getTime()
  let day = eventDayCache.get(key)
  if (day === undefined) {
    if (eventDayCache.size > 200_000) eventDayCache.clear()
    day = brusselsYmd(effectiveStart(at))
    eventDayCache.set(key, day)
  }
  return day
}

const byTime = (a: StatusChange, b: StatusChange) => a.createdAt.getTime() - b.createdAt.getTime()
// Sorted once per ticket object (callers never mutate the rows).
const sortedCache = new WeakMap<FigureTicket, StatusChange[]>()
const sortedRows = (t: FigureTicket): StatusChange[] => {
  let rows = sortedCache.get(t)
  if (!rows) { rows = [...t.statusRows].sort(byTime); sortedCache.set(t, rows) }
  return rows
}

/** The instants at which the ticket was solved (see the module comment). */
export function solveInstants(t: FigureTicket, rows: StatusChange[] = sortedRows(t)): Date[] {
  const fromHistory = rows
    .filter(r => r.newValue != null && DONE.has(r.newValue) && !(r.oldValue != null && DONE.has(r.oldValue)))
    .map(r => r.createdAt)
  if (fromHistory.length) return fromHistory
  if (DONE.has(t.status) && t.actualEnd) return [brusselsEndOfDay(brusselsYmd(t.actualEnd))]
  return []
}

/** Business days from received to `solvedAt`, minus the time spent On hold / Escalated to L2; at least 0. */
function resolutionDays(t: FigureTicket, rows: StatusChange[], solvedAt: Date): number {
  const total = businessDaysBetween(t.receivedAt, solvedAt)
  return Math.max(0, total - businessDaysInStatuses(rows, PAUSED, t.receivedAt, solvedAt))
}

/** Received, solved, completion and resolution time for the days of `range`. */
export function periodFigures(
  tickets: FigureTicket[], range: DayRange, historyStart: Date, now: Date,
): PeriodFigures {
  void now // part of the signature for symmetry with the other figures; solve events are all in the past
  const received: string[] = []
  const solved: string[] = []
  const measured = new Set<string>()
  const excludedIds = new Set<string>()
  const outlierIds = new Set<string>()
  let sum = 0
  let count = 0
  let excluded = 0
  let outliers = 0

  for (const t of tickets) {
    if (inRange(eventDay(t.receivedAt), range)) received.push(t.id)
    const rows = sortedRows(t)
    const events = solveInstants(t, rows).filter(s => inRange(eventDay(s), range))
    if (!events.length) continue
    solved.push(t.id)
    // One resolution time per solved ticket: its last solve in the range (a Done -> In progress -> Done correction
    // in the same period must not count the ticket twice), so the average covers the same tickets as `solved`.
    const last = events[events.length - 1]
    if (t.isOutlier) { outliers++; outlierIds.add(t.id); continue }
    if (t.receivedAt.getTime() < historyStart.getTime()) { excluded++; excludedIds.add(t.id); continue }
    sum += resolutionDays(t, rows, last)
    count++
    measured.add(t.id)
  }

  return {
    range,
    received: counted(received),
    solved: counted(solved),
    completionPct: pct(solved.length, received.length),
    resolution: {
      avg: count ? round1(sum / count) : null,
      count, excluded, outliers,
      ids: [...measured], excludedIds: [...excludedIds], outlierIds: [...outlierIds],
    },
  }
}

/** Tickets open at instant `at`; `count` is null (unavailable) when `at` is before the start of the history. */
export function backlogAt(
  tickets: FigureTicket[], at: Date, historyStart: Date,
): { count: number | null; ids: string[] } {
  if (at.getTime() < historyStart.getTime()) return { count: null, ids: [] }
  const ids: string[] = []
  for (const t of tickets) {
    const s = statusAtInstant(t.receivedAt, null, t.status, sortedRows(t), at)
    if (s != null && OPEN.has(s)) ids.push(t.id)
  }
  return { count: ids.length, ids }
}

/** One point per week, oldest first. The running week (cut-off in the future) reads its backlog at `now`. */
export function weeklySeries(
  tickets: FigureTicket[], weeks: Week[], historyStart: Date, now: Date,
): WeekPoint[] {
  return weeks.map(w => {
    const partial = w.cutoff.getTime() > now.getTime()
    const f = periodFigures(tickets, { from: w.monday, to: w.friday }, historyStart, now)
    return {
      week: { id: w.id, monday: w.monday, friday: w.friday },
      partial,
      received: f.received,
      solved: f.solved,
      completionPct: f.completionPct,
      avgResolution: f.resolution,
      backlog: backlogAt(tickets, partial ? now : w.cutoff, historyStart),
    }
  })
}

/**
 * The tickets received in `range`, grouped by their status at the cut-off (end of the range's last day, or `now`
 * when that is still ahead). The five groups sum to the number received.
 */
export function completionSplit(tickets: FigureTicket[], range: DayRange, now: Date): CompletionSplit {
  const cutoff = range.to && brusselsEndOfDay(range.to).getTime() < now.getTime() ? brusselsEndOfDay(range.to) : now
  const g = { solved: [] as string[], atL2: [] as string[], onHold: [] as string[], notStarted: [] as string[], inProgress: [] as string[] }
  for (const t of tickets) {
    if (!inRange(eventDay(t.receivedAt), range)) continue
    const s = statusAtInstant(t.receivedAt, null, t.status, sortedRows(t), cutoff) ?? t.status
    if (DONE.has(s)) g.solved.push(t.id)
    else if (s === 'ESCALATED_TO_L2') g.atL2.push(t.id)
    else if (s === 'ON_HOLD') g.onHold.push(t.id)
    else if (s === 'NOT_YET_STARTED') g.notStarted.push(t.id)
    else g.inProgress.push(t.id) // IN_PROGRESS, REOPENED
  }
  return {
    cutoff: cutoff.toISOString(),
    solved: counted(g.solved), atL2: counted(g.atL2), onHold: counted(g.onHold),
    notStarted: counted(g.notStarted), inProgress: counted(g.inProgress),
  }
}

const DAY_MS = 86_400_000
const mondayOf = (ymd: string): string => {
  const d = new Date(`${ymd}T00:00:00Z`)
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10)
}

/**
 * The weeks ending with the (calendar) week of `range.to`: at least `minWeeks`, or every week of the range when
 * it covers more. An open `to` means the week of `now`; an open `from` just gives `minWeeks`.
 */
export function weeksForFrame(range: DayRange, minWeeks: number, now: Date = new Date()): Week[] {
  const lastMonday = range.to ? mondayOf(range.to) : mondayOf(brusselsYmd(now))
  // weekOf on a Monday 00:00 Brussels (a holiday rolls to Tuesday, still the same week).
  const last = weekOf(new Date(`${lastMonday}T12:00:00Z`))
  let n = minWeeks
  if (range.from) {
    const span = Math.round((Date.parse(`${lastMonday}T00:00:00Z`) - Date.parse(`${mondayOf(range.from)}T00:00:00Z`)) / (7 * DAY_MS)) + 1
    n = Math.max(minWeeks, span)
  }
  return weeksEndingWith(last, n)
}
