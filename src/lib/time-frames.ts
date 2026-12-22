/**
 * Time frames for the Export dialog: presets resolved to an inclusive range of Brussels calendar
 * days (yyyy-mm-dd). The server resolves presets at request time, so "Today" is the day the file is
 * made. Exports filter tickets on `startDate` (a date; reliable for every ticket).
 */

export const TIME_FRAMES = [
  { id: 'all', label: 'All time' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'thisWeek', label: 'This week' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'thisMonth', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'last3Months', label: 'Last 3 months' },
  { id: 'thisYear', label: 'This year' },
  { id: 'custom', label: 'Custom' },
] as const
export type TimeFrame = (typeof TIME_FRAMES)[number]['id']

export interface DayRange {
  /** Inclusive first day, yyyy-mm-dd; null = open-ended. */
  from: string | null
  /** Inclusive last day, yyyy-mm-dd; null = open-ended. */
  to: string | null
}

const YMD = /^\d{4}-\d{2}-\d{2}$/
export const isYmd = (v: unknown): v is string => typeof v === 'string' && YMD.test(v)

export function isTimeFrame(v: unknown): v is TimeFrame {
  return typeof v === 'string' && TIME_FRAMES.some(f => f.id === v)
}

export function timeFrameLabel(f: TimeFrame): string {
  return TIME_FRAMES.find(t => t.id === f)?.label ?? 'All time'
}

/** The Brussels calendar day of an instant, yyyy-mm-dd. */
// Built once: constructing an Intl.DateTimeFormat is expensive and this runs hundreds of thousands of times in reports.
// 'en-CA' formats as yyyy-mm-dd.
const BRUSSELS_YMD = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' })

export function brusselsYmd(d: Date): string {
  const p: Record<string, string> = {}
  for (const x of BRUSSELS_YMD.formatToParts(d)) p[x.type] = x.value
  return `${p.year}-${p.month}-${p.day}`
}

// Calendar arithmetic on yyyy-mm-dd strings, done in UTC so no timezone or DST can shift a day.
const parse = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (ymd: string, n: number) => { const d = parse(ymd); d.setUTCDate(d.getUTCDate() + n); return fmt(d) }
const monthStart = (ymd: string, deltaMonths = 0) => {
  const d = parse(ymd)
  return fmt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + deltaMonths, 1)))
}

/**
 * The inclusive day range of a time frame, in Brussels days. `custom` uses `custom` as given
 * (an end before the start is swapped). `all` is fully open.
 */
export function resolveTimeFrame(frame: TimeFrame, now: Date, custom: DayRange = { from: null, to: null }): DayRange {
  const today = brusselsYmd(now)
  switch (frame) {
    case 'all': return { from: null, to: null }
    case 'today': return { from: today, to: today }
    case 'yesterday': { const y = addDays(today, -1); return { from: y, to: y } }
    case 'thisWeek': {
      const dow = (parse(today).getUTCDay() + 6) % 7 // Monday = 0
      return { from: addDays(today, -dow), to: today }
    }
    case 'last7': return { from: addDays(today, -6), to: today }
    case 'thisMonth': return { from: monthStart(today), to: today }
    case 'lastMonth': return { from: monthStart(today, -1), to: addDays(monthStart(today), -1) }
    case 'last3Months': return { from: monthStart(today, -2), to: today }
    case 'thisYear': return { from: `${today.slice(0, 4)}-01-01`, to: today }
    case 'custom': {
      const from = isYmd(custom.from) ? custom.from : null
      const to = isYmd(custom.to) ? custom.to : null
      return from && to && from > to ? { from: to, to: from } : { from, to }
    }
  }
}

/** "14 Dec 2026" from yyyy-mm-dd (no timezone involved). */
export function formatYmd(ymd: string): string {
  const d = parse(ymd)
  return `${d.getUTCDate()} ${d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })} ${d.getUTCFullYear()}`
}

/**
 * Words for a resolved frame, for summaries, file sheets and the PDF:
 * "All time", "Last 7 days (8 Dec 2026 – 14 Dec 2026)", "Custom: from 1 Dec 2026".
 */
export function describeTimeFrame(frame: TimeFrame, range: DayRange): string {
  if (frame === 'all' || (!range.from && !range.to)) return 'All time'
  const span = range.from && range.to
    ? (range.from === range.to ? formatYmd(range.from) : `${formatYmd(range.from)} – ${formatYmd(range.to)}`)
    : range.from ? `from ${formatYmd(range.from)}` : `until ${formatYmd(range.to!)}`
  return frame === 'custom' ? `Custom: ${span}` : `${timeFrameLabel(frame)} (${span})`
}

/** Whether a ticket's startDate (ISO) falls in the range, comparing Brussels days. */
export function inDayRange(startIso: string, range: DayRange): boolean {
  if (!range.from && !range.to) return true
  const day = brusselsYmd(new Date(startIso))
  return (!range.from || day >= range.from) && (!range.to || day <= range.to)
}
