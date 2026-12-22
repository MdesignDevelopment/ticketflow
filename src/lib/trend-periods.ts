import { brusselsYmd, formatYmd, type DayRange } from '@/lib/time-frames'

/**
 * Periods of the Trends page and the period each one is compared with. Ranges are inclusive Brussels
 * calendar days (yyyy-mm-dd). Rolling periods start on the 1st of a month so monthly charts have whole
 * months (the current month is partial).
 *
 * - last3m / last6m / last12m: from the 1st of the month N-1 months ago to today;
 *   compared with the N months just before, up to the same day of the month.
 * - ytd: 1 Jan to today; compared with 1 Jan to the same day last year.
 * - lastYear: the previous calendar year; compared with the year before.
 * - all: everything; no comparison.
 */
export const TREND_PERIODS = [
  { id: 'last3m', label: 'Last 3 months' },
  { id: 'last6m', label: 'Last 6 months' },
  { id: 'last12m', label: 'Last 12 months' },
  { id: 'ytd', label: 'Year to date' },
  { id: 'lastYear', label: 'Last year' },
  { id: 'all', label: 'All time' },
] as const
export type TrendPeriod = (typeof TREND_PERIODS)[number]['id']
export const DEFAULT_TREND_PERIOD: TrendPeriod = 'last12m'

export function isTrendPeriod(v: unknown): v is TrendPeriod {
  return typeof v === 'string' && TREND_PERIODS.some(p => p.id === v)
}

export interface ResolvedTrendPeriod {
  period: TrendPeriod
  label: string
  /** Inclusive day range; for 'all' both ends are null. */
  current: DayRange
  /** The comparison range, or null for 'all'. */
  previous: DayRange | null
  /** "1 Jan 2026 – 14 Dec 2026" / "All time". */
  currentText: string
  /** "1 Jan 2025 – 14 Dec 2025", or null. */
  previousText: string | null
}

// Calendar arithmetic on yyyy-mm-dd in UTC (no timezone/DST shifts).
const parse = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
/** Same day `n` months earlier/later, clamped to the month's length (31 Mar − 1 month = 28/29 Feb). */
function addMonths(ymd: string, n: number): string {
  const d = parse(ymd)
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + n
  const ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12
  return fmt(new Date(Date.UTC(ty, tm, Math.min(d.getUTCDate(), daysInMonth(ty, tm)))))
}
const firstOfMonth = (ymd: string) => `${ymd.slice(0, 7)}-01`

const span = (r: DayRange) => (r.from && r.to ? `${formatYmd(r.from)} – ${formatYmd(r.to)}` : 'All time')

export function resolveTrendPeriod(period: TrendPeriod, now: Date): ResolvedTrendPeriod {
  const today = brusselsYmd(now)
  const year = Number(today.slice(0, 4))
  let current: DayRange
  let previous: DayRange | null
  switch (period) {
    case 'last3m': case 'last6m': case 'last12m': {
      const n = period === 'last3m' ? 3 : period === 'last6m' ? 6 : 12
      current = { from: firstOfMonth(addMonths(today, -(n - 1))), to: today }
      previous = { from: addMonths(current.from!, -n), to: addMonths(today, -n) }
      break
    }
    case 'ytd':
      current = { from: `${year}-01-01`, to: today }
      previous = { from: `${year - 1}-01-01`, to: addMonths(today, -12) }
      break
    case 'lastYear':
      current = { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` }
      previous = { from: `${year - 2}-01-01`, to: `${year - 2}-12-31` }
      break
    case 'all':
      current = { from: null, to: null }
      previous = null
      break
  }
  return {
    period,
    label: TREND_PERIODS.find(p => p.id === period)!.label,
    current,
    previous,
    currentText: span(current),
    previousText: previous ? span(previous) : null,
  }
}

/** The months (yyyy-mm) a range covers, oldest first; for an open range, from `firstMonth` to the current month. */
export function monthsOf(range: DayRange, now: Date, firstMonth?: string): string[] {
  const from = (range.from ?? (firstMonth ? `${firstMonth}-01` : brusselsYmd(now))).slice(0, 7)
  const to = (range.to ?? brusselsYmd(now)).slice(0, 7)
  const out: string[] = []
  for (let m = `${from}-01`; m.slice(0, 7) <= to; m = addMonths(m, 1)) out.push(m.slice(0, 7))
  return out
}

/** "Jan 26" for a yyyy-mm month. */
export function monthLabel(ym: string): string {
  const d = parse(`${ym}-01`)
  return `${d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })} ${String(d.getUTCFullYear()).slice(2)}`
}
