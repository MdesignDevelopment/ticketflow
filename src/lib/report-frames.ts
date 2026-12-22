import { isBusinessDay, weekOf, brusselsStartOfDay } from '@/lib/be-calendar'
import { brusselsYmd, isYmd, type DayRange } from '@/lib/time-frames'

/**
 * Time frames of a report and the period each one is compared with. Ranges are inclusive Brussels
 * calendar days (yyyy-mm-dd). Pure: safe to import from client components.
 */
export const REPORT_PRESETS = [
  { id: 'thisWeek', label: 'This week' },
  { id: 'lastWeek', label: 'Last week' },
  { id: 'thisMonth', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'lastQuarter', label: 'Last quarter' },
  { id: 'custom', label: 'Custom' },
] as const
export type ReportPreset = (typeof REPORT_PRESETS)[number]['id']

export function isReportPreset(v: unknown): v is ReportPreset {
  return typeof v === 'string' && REPORT_PRESETS.some(p => p.id === v)
}

/** A closed day range (both ends known). */
export interface ClosedRange { from: string; to: string }

export interface ResolvedReportFrame {
  preset: ReportPreset
  current: ClosedRange & DayRange
  previous: ClosedRange & DayRange
  /** "Mon 7 – Fri 11 Dec 2026" */
  currentText: string
  /** "vs Mon 30 Nov – Fri 4 Dec 2026" */
  previousText: string
  label: string
}

const DAY_MS = 86_400_000
const parse = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (ymd: string, n: number) => fmt(new Date(parse(ymd).getTime() + n * DAY_MS))
const dow = (ymd: string) => (parse(ymd).getUTCDay() + 6) % 7 // Monday = 0
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
const pad = (n: number) => String(n).padStart(2, '0')
const ymdOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

/** Same day `n` months earlier/later, clamped to the month's length (31 Mar − 1 month = 28/29 Feb). */
function addMonths(ymd: string, n: number): string {
  const d = parse(ymd)
  const m = d.getUTCMonth() + n
  const ty = d.getUTCFullYear() + Math.floor(m / 12)
  const tm = ((m % 12) + 12) % 12
  return ymdOf(ty, tm, Math.min(d.getUTCDate(), daysInMonth(ty, tm)))
}
const firstOfMonth = (ymd: string) => `${ymd.slice(0, 7)}-01`
const lastOfMonth = (ymd: string) => addDays(firstOfMonth(addMonths(firstOfMonth(ymd), 1)), -1)
const firstOfQuarter = (ymd: string) => {
  const m = Number(ymd.slice(5, 7)) - 1
  return ymdOf(Number(ymd.slice(0, 4)), m - (m % 3), 1)
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const part = (ymd: string) => ({ w: WD[parse(ymd).getUTCDay()], d: Number(ymd.slice(8)), m: MON[Number(ymd.slice(5, 7)) - 1], y: ymd.slice(0, 4) })

/** "Mon 7 – Fri 11 Dec 2026", "Mon 30 Nov – Fri 4 Dec 2026", "Mon 7 Dec 2026" for a single day. */
export function formatRangeText(from: string, to: string): string {
  const a = part(from), b = part(to)
  if (from === to) return `${b.w} ${b.d} ${b.m} ${b.y}`
  const start = a.y !== b.y ? `${a.w} ${a.d} ${a.m} ${a.y}` : a.m !== b.m ? `${a.w} ${a.d} ${a.m}` : `${a.w} ${a.d}`
  return `${start} – ${b.w} ${b.d} ${b.m} ${b.y}`
}

/** "7–11 Dec 2026", "30 Nov – 4 Dec 2026", "28 Dec 2026 – 1 Jan 2027"; without the year: "30 Nov – 4 Dec". */
export function formatShortRange(from: string, to: string, withYear = true): string {
  const a = part(from), b = part(to)
  const y = withYear ? ` ${b.y}` : ''
  if (from === to) return `${b.d} ${b.m}${y}`
  if (a.y !== b.y) return withYear ? `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}` : `${a.d} ${a.m} – ${b.d} ${b.m}`
  if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m}${y}`
  return `${a.d}–${b.d} ${b.m}${y}`
}

/** The ISO week number when the range lies within one Monday-to-Sunday week starting on its Monday, else null. */
export function reportWeekNumber(from: string, to: string): number | null {
  if (dow(from) !== 0 || to > addDays(from, 6)) return null
  return Number(weekOf(brusselsStartOfDay(from)).id.split('-W')[1])
}

function weekRange(monday: string, throughDow = 4): ClosedRange {
  return { from: monday, to: addDays(monday, throughDow) }
}

function businessDaysIn(from: string, to: string): number {
  let n = 0
  for (let d = from; d <= to; d = addDays(d, 1)) if (isBusinessDay(d)) n++
  return n
}

/** The previous period of a custom range: same number of business days, ending on the last business day before `from`. */
function previousCustom(from: string, to: string): ClosedRange {
  const n = Math.max(1, businessDaysIn(from, to))
  let end = addDays(from, -1)
  while (!isBusinessDay(end)) end = addDays(end, -1)
  let start = end
  for (let left = n - 1; left > 0; ) {
    start = addDays(start, -1)
    if (isBusinessDay(start)) left--
  }
  return { from: start, to: end }
}

/**
 * Resolves a preset to the reporting period and its comparison period, in Brussels days.
 * `custom` needs `custom.from` / `custom.to` (yyyy-mm-dd; swapped when reversed, `to` capped at today);
 * throws an Error with a user-facing message otherwise.
 */
export function resolveReportFrame(
  preset: ReportPreset, now: Date, custom?: { from?: string | null; to?: string | null },
): ResolvedReportFrame {
  const today = brusselsYmd(now)
  let current: ClosedRange
  let previous: ClosedRange
  switch (preset) {
    case 'thisWeek': {
      const monday = addDays(today, -dow(today))
      const d = dow(today)
      if (d >= 5) {
        current = weekRange(monday)
        previous = weekRange(addDays(monday, -7))
      } else {
        current = { from: monday, to: today }
        previous = weekRange(addDays(monday, -7), d)
      }
      break
    }
    case 'lastWeek': {
      const monday = addDays(addDays(today, -dow(today)), -7)
      current = weekRange(monday)
      previous = weekRange(addDays(monday, -7))
      break
    }
    case 'thisMonth':
      current = { from: firstOfMonth(today), to: today }
      previous = { from: firstOfMonth(addMonths(today, -1)), to: addMonths(today, -1) }
      break
    case 'lastMonth': {
      const prevMonth = addMonths(firstOfMonth(today), -1)
      current = { from: prevMonth, to: lastOfMonth(prevMonth) }
      const before = addMonths(prevMonth, -1)
      previous = { from: before, to: lastOfMonth(before) }
      break
    }
    case 'lastQuarter': {
      const start = addMonths(firstOfQuarter(today), -3)
      current = { from: start, to: addDays(addMonths(start, 3), -1) }
      const before = addMonths(start, -3)
      previous = { from: before, to: addDays(start, -1) }
      break
    }
    case 'custom': {
      if (!isYmd(custom?.from) || !isYmd(custom?.to)) throw new Error('Choose a start and an end date.')
      let from = custom.from, to = custom.to
      if (Number.isNaN(parse(from).getTime()) || Number.isNaN(parse(to).getTime()) || fmt(parse(from)) !== from || fmt(parse(to)) !== to) {
        throw new Error('Choose valid dates.')
      }
      if (from > to) [from, to] = [to, from]
      if (to > today) to = today
      if (from > to) throw new Error('The period cannot start in the future.')
      current = { from, to }
      previous = previousCustom(from, to)
      break
    }
  }
  return {
    preset,
    current,
    previous,
    currentText: formatRangeText(current.from, current.to),
    previousText: `vs ${formatRangeText(previous.from, previous.to)}`,
    label: REPORT_PRESETS.find(p => p.id === preset)!.label,
  }
}

/** The default title of a new report. */
export function defaultReportTitle(preset: ReportPreset, current: ClosedRange): string {
  switch (preset) {
    case 'thisWeek': case 'lastWeek': {
      const [y, w] = weekOf(brusselsStartOfDay(current.from)).id.split('-W')
      return `Weekly report — W${w} ${y}`
    }
    case 'thisMonth': case 'lastMonth':
      return `Monthly report — ${MONTHS[Number(current.from.slice(5, 7)) - 1]} ${current.from.slice(0, 4)}`
    case 'lastQuarter':
      return `Quarterly report — Q${Math.floor((Number(current.from.slice(5, 7)) - 1) / 3) + 1} ${current.from.slice(0, 4)}`
    case 'custom':
      return `Report — ${formatShortRange(current.from, current.to)}`
  }
}
