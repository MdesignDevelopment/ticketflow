/**
 * What each setting does, shown before it is saved: a sentence and a business-day timeline per setting.
 * Pure, unit-tested. Every preview follows the rule the app applies (see the comment on each):
 * day 0 is the Monday the ticket starts; days count business days.
 */

/** A piece of a sentence; bold pieces are the days and values that change. */
export type Part = { text: string; bold?: boolean }
export type Tone = 'new' | 'blank' | 'old' | 'mark' | 'after'
export interface Cell { tone: Tone; text?: string }
export interface Timeline { sentence: Part[]; cells: Cell[]; legend: { tone: Tone; label: string }[] }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
export const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']

/** "Thursday", "next Tuesday", "Wednesday in 2 weeks": business day `d` after a Monday. */
export function dayName(d: number): string {
  const name = DAYS[d % 5]
  const week = Math.floor(d / 5)
  return week === 0 ? name : week === 1 ? `next ${name}` : `${name} in ${week} weeks`
}

/** Two weeks, or up to four when the event falls later. */
export const timelineDays = (lastEvent: number) => Math.min(20, Math.max(10, Math.ceil((lastEvent + 2) / 5) * 5))

const cells = (n: number, at: (d: number) => Cell): Cell[] => Array.from({ length: n }, (_, d) => at(d))
const b = (text: string): Part => ({ text, bold: true })
const t = (text: string): Part => ({ text })
const bd = (n: number) => `${n} business ${n === 1 ? 'day' : 'days'}`

/** Ticket ageing: new while age ≤ `low`, ageing while ≤ `high`, old once age > `high` (getDailyOpsData shapeAging). */
export function ageingPreview(low: number, high: number): Timeline {
  return {
    sentence: low === 0
      ? [t('A ticket opened on '), b('Monday'), t(' is new that day only and listed as old from '), b(dayName(high + 1)), t('.')]
      : [t('A ticket opened on '), b('Monday'), t(' is new until '), b(dayName(low)), t(' and listed as old from '), b(dayName(high + 1)), t('.')],
    cells: cells(timelineDays(high + 1), d =>
      d === 0 ? { tone: 'new', text: 'Open' }
      : d <= low ? { tone: 'new' }
      : d <= high ? { tone: 'blank' }
      : d === high + 1 ? { tone: 'old', text: 'Old' }
      : { tone: 'old' }),
    legend: [{ tone: 'new', label: 'New' }, { tone: 'blank', label: 'Ageing' }, { tone: 'old', label: 'Old' }],
  }
}

/** Reminder: due once the ticket has waited `n` business days without one (shapeReminders: waitingDays ≥ n). */
export function reminderPreview(n: number): Timeline {
  return {
    sentence: [t('Waiting for the partner since '), b('Monday'), t(' → reminder sent on '), b(dayName(n)), t('.')],
    cells: cells(timelineDays(n), d =>
      d === n ? { tone: 'mark', text: 'Remind' } : d === 0 ? { tone: 'blank', text: 'Wait' } : d < n ? { tone: 'blank' } : { tone: 'after' }),
    legend: [{ tone: 'blank', label: 'Waiting' }, { tone: 'mark', label: 'Reminder sent' }],
  }
}

/** Reopen window: until the end of the `n`-th business day after the solved day (reopenWindowEnd). */
export function reopenPreview(n: number): Timeline {
  return {
    sentence: [t('Solved on '), b('Monday'), t(' → can be reopened until '), b(dayName(n)), t(', closed after that.')],
    cells: cells(timelineDays(n + 1), d =>
      d === 0 ? { tone: 'new', text: 'Solved' } : d <= n ? { tone: 'new' } : d === n + 1 ? { tone: 'after', text: 'Closed' } : { tone: 'after' }),
    legend: [{ tone: 'new', label: 'Can be reopened' }, { tone: 'after', label: 'Closed' }],
  }
}

/** Back from L2: flagged once its status hasn't changed for more than `n` business days (shapeReturned: daysSince > n). */
export function returnedPreview(n: number): Timeline {
  return {
    sentence: [t('Returned by L2 on '), b('Monday'), t(', nothing done → flagged on '), b(dayName(n + 1)), t('.')],
    cells: cells(timelineDays(n + 1), d =>
      d === 0 ? { tone: 'blank', text: 'Back' } : d <= n ? { tone: 'blank' } : d === n + 1 ? { tone: 'old', text: 'Flag' } : { tone: 'after' }),
    legend: [{ tone: 'blank', label: 'Quiet' }, { tone: 'old', label: 'Flagged' }],
  }
}

/** First-reply promise: within it when resolved in `n` business days or fewer (Trends, General, Performance). */
export function promisePreview(n: number): Timeline & { label: string } {
  return {
    sentence: n === 0
      ? [t('Opened on '), b('Monday'), t(' → answer due by the end of the same day.')]
      : [t('Opened on '), b('Monday'), t(' → answer due by the end of '), b(dayName(n)), t('.')],
    cells: cells(timelineDays(n + 1), d =>
      d === 0 ? { tone: 'new', text: n === 0 ? 'Due' : 'Open' }
      : d < n ? { tone: 'new' }
      : d === n ? { tone: 'new', text: 'Due' }
      : d === n + 1 ? { tone: 'old', text: 'Late' }
      : { tone: 'old' }),
    legend: [{ tone: 'new', label: 'Within promise' }, { tone: 'old', label: 'Late' }],
    label: `Within promise · resolved within ${bd(n)}`,
  }
}

/** L2 age groups: recent when age < `short`, old when age > `long` (getL2Data ageBucket). */
export function l2Groups(short: number, long: number, ages: number[]) {
  const recent = ages.filter(a => a < short).length
  const old = ages.filter(a => a > long).length
  const scale = Math.max(30, Math.ceil((long + 10) / 10) * 10)
  return {
    sentence: [t('Recent under '), b(String(short)), t(' business days · in between · old over '), b(String(long)), t('.')] as Part[],
    /** Widths in % of the bar: recent, in between, old. */
    segments: [short / scale, (long - short) / scale, (scale - long) / scale].map(x => x * 100),
    scale,
    today: { recent, between: ages.length - recent - old, old, open: ages.length },
  }
}

/** Weeks in trend charts: the last `n` full weeks of `weeks` (oldest first). */
export function trendPreview<W>(n: number, weeks: W[]) {
  return { sentence: [t('Weekly charts show the last '), b(String(n)), t(' full weeks.')] as Part[], weeks: weeks.slice(-n) }
}
