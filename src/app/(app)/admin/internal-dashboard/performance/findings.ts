/**
 * The Performance tab's figures, sentences and "Needs a decision" findings.
 * Pure functions over /api/admin/performance (PerfData): no I/O, safe on server and client, unit-tested.
 * Days to close are calendar days over closed tickets; "typical days" are business days, the median.
 */
import type { DecisionProps } from '@/components/dashboard/ReportBlocks'
import { compactRange, countWord } from '@/app/(app)/dashboard/trends/findings'
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import type { PerfCategory, PerfData, PerfWeek } from '../types'

export type Period = { from: string; to: string }

/** Weeks in the "last weeks" figure. */
export const RECENT_WEEKS = 4
/** A quiet run of Category 2 and 3 must last this many weeks to be a finding. */
export const MIN_QUIET_WEEKS = 8

export const CATEGORY_COLORS: Record<string, string> = {
  CATEGORY_1: 'var(--chart-1)',
  CATEGORY_2: 'var(--chart-4)',
  CATEGORY_3: 'var(--chart-3)',
}
export const colorOf = (c: PerfCategory) => (c.category ? CATEGORY_COLORS[c.category] ?? 'var(--ink-muted)' : 'var(--ink-muted)')

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** "15 Jun" for "2026-06-15". */
export const dayMonth = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]}`
export const sundayOf = (w: PerfWeek) => addDays(w.monday, 6)

// ─── Head ────────────────────────────────────────────────────────────────────

/** "1 Jan – 17 Dec 2026, weeks 1 to 51. Days to close are calendar days, closed tickets only." */
export function headLine(data: Pick<PerfData, 'weeks'> | null, quick: string, period: Period): string {
  if (!period.from || !period.to) return ''
  let line = `${quick === 'all' ? 'All time, ' : ''}${compactRange(period.from, period.to)}`
  const weeks = data?.weeks ?? []
  if (weeks.length > 1) {
    const a = weeks[0]
    const b = weeks[weeks.length - 1]
    line += a.year === b.year ? `, weeks ${fmtN(a.week)} to ${fmtN(b.week)}` : `, week ${fmtN(a.week)} of ${a.year} to week ${fmtN(b.week)} of ${b.year}`
  }
  return `${line}. Days to close are calendar days, closed tickets only.`
}

// ─── Figures ─────────────────────────────────────────────────────────────────

export const completeWeeks = (weeks: PerfWeek[]) => weeks.filter(w => !w.partial)

/** The last RECENT_WEEKS complete weeks: their average and week numbers. */
export function recentWeeks(weeks: PerfWeek[], n = RECENT_WEEKS) {
  const done = completeWeeks(weeks)
  if (done.length < n) return null
  const last = done.slice(-n)
  return { weeks: last, avg: sum(last.map(w => w.total)) / n, first: last[0], last: last[n - 1] }
}

/** Named categories with at least one closed ticket, slowest first. */
const timed = (data: PerfData) => data.byCategory.filter(c => c.category && c.closed > 0)
export const slowest = (data: PerfData): PerfCategory | null => [...timed(data)].sort((a, b) => b.avgDays - a.avgDays)[0] ?? null
export const fastest = (data: PerfData): PerfCategory | null => [...timed(data)].sort((a, b) => a.avgDays - b.avgDays)[0] ?? null

/** How many times slower the slowest category is than the fastest, rounded; null when not comparable. */
export function slowRatio(data: PerfData): number | null {
  const s = slowest(data)
  const f = fastest(data)
  if (!s || !f || s === f || f.avgDays <= 0) return null
  return Math.round(s.avgDays / f.avgDays)
}

export interface Share { key: string; label: string; color: string; ticketsPct: number; daysPct: number }

/** Each category's share of tickets received and of all days spent closing (closed tickets × average days). */
export function closingShares(data: PerfData): Share[] {
  const rows = data.byCategory.filter(c => c.tickets > 0 || c.closed > 0)
  const tickets = sum(rows.map(c => c.tickets))
  const days = sum(rows.map(c => c.closed * c.avgDays))
  return rows.map(c => ({
    key: c.category ?? 'none', label: c.label, color: colorOf(c),
    ticketsPct: pct(c.tickets, tickets), daysPct: pct(c.closed * c.avgDays, days),
  }))
}

/** Whole percents that keep tiny shares visible: "<1". */
export const fmtShare = (p: number) => (p > 0 && p < 1 ? '<1' : fmtN(Math.round(p)))

/** The slowest category takes a far larger share of closing time than of tickets. */
export function outsizedShare(data: PerfData): (Share & { category: PerfCategory }) | null {
  const s = slowest(data)
  if (!s || timed(data).length < 2) return null
  const share = closingShares(data).find(x => x.key === s.category)
  if (!share || share.daysPct < 25 || share.daysPct < share.ticketsPct * 3) return null
  return { ...share, category: s }
}

/** 4-week average ending at each week; null until four complete weeks in a row are available. */
export function rollingAverage(weeks: PerfWeek[], n = RECENT_WEEKS): (number | null)[] {
  return weeks.map((_, i) => {
    if (i < n - 1) return null
    const win = weeks.slice(i - n + 1, i + 1)
    return win.some(w => w.partial) ? null : sum(win.map(w => w.total)) / n
  })
}

/** The busiest and quietest complete weeks. */
export function extremes(weeks: PerfWeek[]) {
  const done = completeWeeks(weeks)
  if (!done.length) return null
  const peak = done.reduce((a, b) => (b.total > a.total ? b : a))
  const low = done.reduce((a, b) => (b.total < a.total ? b : a))
  return { peak, low }
}

/** Nearest-rank percentile of the complete weeks' totals. */
function weekPercentile(weeks: PerfWeek[], p: number): number {
  const s = completeWeeks(weeks).map(w => w.total).sort((a, b) => a - b)
  return s.length ? s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)] : 0
}

export interface QuietRun { start: number; weeks: number; count: number; before: number }

/**
 * Category 2 and 3 tickets dried up: from `start` to the end every week has at most one, over at least
 * MIN_QUIET_WEEKS weeks, after weeks that averaged two or more.
 */
export function quietRun(weeks: PerfWeek[]): QuietRun | null {
  const v = weeks.map(w => w.cat2 + w.cat3)
  let start = v.length
  while (start > 0 && v[start - 1] <= 1) start--
  const n = v.length - start
  if (n < MIN_QUIET_WEEKS || start < 4) return null
  const before = sum(v.slice(0, start))
  if (before / start < 2) return null
  return { start, weeks: n, count: sum(v.slice(start)), before }
}

// ─── Sentences ───────────────────────────────────────────────────────────────

const yearWords = (quick: string) => (quick === 'year' ? 'of the year' : 'of the period')

export function weeklyTakeaway(data: PerfData): string {
  const ex = extremes(data.weeks)
  if (!ex) return 'No complete week in this period yet.'
  let line = `Busiest week: ${s(ex.peak.total, 'ticket')} in week ${fmtN(ex.peak.week)}; quietest: ${fmtN(ex.low.total)} in week ${fmtN(ex.low.week)}.`
  const recent = recentWeeks(data.weeks)
  if (recent) {
    const diff = Math.round(recent.avg - data.kpis.avgTicketsPerWeek)
    line += diff === 0 ? ' The last 4 weeks run at the average.' : ` The last 4 weeks run ${fmtN(Math.abs(diff))} a week ${diff > 0 ? 'above' : 'below'} the average.`
  }
  return line
}

export function chartSubtitle(data: PerfData): string {
  const c1 = data.byCategory.find(c => c.category === 'CATEGORY_1')
  const share = Math.round(pct(c1?.tickets ?? 0, data.kpis.totalTickets))
  return share >= 90
    ? `Category 1 is ${fmtN(share)}% of tickets, so it is not drawn separately.`
    : 'Category 1 is the difference between the two panels.'
}

export function timeTakeaway(data: PerfData): string {
  const sl = slowest(data)
  const f = fastest(data)
  if (!sl || !f) return 'No ticket was closed in this period.'
  if (sl === f) return `${sl.label} closes in ${fmtNum(sl.avgDays)} days on average.`
  const ratio = slowRatio(data)
  return ratio != null && ratio >= 5
    ? `${f.label} closes in ${fmtNum(f.avgDays)} days. ${sl.label} is a different kind of work and needs its own target.`
    : `Categories close in ${fmtNum(f.avgDays)} to ${fmtNum(sl.avgDays)} days on average.`
}

const s = (n: number, one: string, many = `${one}s`) => `${fmtN(n)} ${n === 1 ? one : many}`

/** "half", "a third"…, else the percent. */
export function shareWords(p: number): string {
  if (p >= 45 && p <= 55) return 'half'
  if (p >= 30 && p < 37) return 'a third'
  if (p >= 62 && p < 70) return 'two thirds'
  if (p >= 70 && p <= 80) return 'three quarters'
  return `${fmtN(Math.round(p))}%`
}

// ─── Needs a decision ────────────────────────────────────────────────────────

export type FindingKey = 'resolution' | 'dataQuality' | 'capacity'
export interface Finding extends DecisionProps { key: FindingKey }

export function resolutionFinding(data: PerfData): Finding | null {
  const o = outsizedShare(data)
  if (!o) return null
  return {
    key: 'resolution',
    eyebrow: 'Resolution time',
    icon: 'clock',
    alarm: true,
    title: `${fmtShare(o.ticketsPct)}% of tickets take ${shareWords(o.daysPct)} of all closing time`,
    text: `${o.label} tickets average ${fmtNum(o.category.avgDays)} days. Give them an owner and a target, or they will keep the overall average high.`,
    action: { label: `Set a ${o.label} target`, href: '/admin/settings' },
  }
}

export function dataQualityFinding(data: PerfData, period: Period): Finding | null {
  const run = quietRun(data.weeks)
  if (!run) return null
  const lastBusy = data.weeks[run.start - 1]
  const firstQuiet = data.weeks[run.start]
  const share = run.start / data.weeks.length
  const about = run.before < 20 ? fmtN(run.before) : `About ${fmtN(Math.round(run.before / 10) * 10)}`
  return {
    key: 'dataQuality',
    eyebrow: 'Data quality',
    icon: 'list-checks',
    alarm: false,
    title: `Categories 2 and 3 vanished after week ${fmtN(lastBusy.week)}`,
    text: `${about} such tickets until ${dayMonth(sundayOf(lastBusy))}, ${fmtN(run.count)} since. Either the work changed or the tagging stopped. `
      + `Until that is clear, the category figures here cover ${share >= 0.4 && share <= 0.6 ? 'the first half' : `the first ${fmtN(run.start)} weeks`} only.`,
    action: { label: 'Check category tagging', href: `/tickets?${new URLSearchParams({ startDate: `${firstQuiet.monday},${period.to}` }).toString()}` },
  }
}

export function capacityFinding(data: PerfData, quick: string): Finding | null {
  const ex = extremes(data.weeks)
  if (!ex || completeWeeks(data.weeks).length < MIN_QUIET_WEEKS) return null
  const { peak, low } = ex
  if (peak.total - low.total < 10 || peak.total < low.total * 1.8) return null
  const avg = data.kpis.avgTicketsPerWeek
  const recent = recentWeeks(data.weeks)
  const near = Math.round(weekPercentile(data.weeks, 90) / 5) * 5
  let text = ''
  if (recent && avg > 0) {
    const gap = (recent.avg - avg) / avg
    const rel = gap >= 0.1 ? 'well above' : gap >= 0.03 ? 'above' : gap <= -0.1 ? 'well below' : gap <= -0.03 ? 'below' : 'close to'
    text = `The last ${fmtN(RECENT_WEEKS)} weeks averaged ${fmtN(Math.round(recent.avg))}, ${rel} the ${fmtN(Math.round(avg))} a week ${yearWords(quick)}. `
  }
  text += near > avg ? `Staff for weeks near ${fmtN(near)}, not for the average.` : 'Staff for the busy weeks, not for the average.'
  return {
    key: 'capacity',
    eyebrow: 'Capacity',
    icon: 'users',
    alarm: false,
    title: `Weekly volume swings from ${fmtN(low.total)} to ${fmtN(peak.total)}`,
    text,
    action: { label: `Review the peak week (W${peak.week})`, href: `/tickets?${new URLSearchParams({ startDate: `${peak.monday},${sundayOf(peak)}` }).toString()}` },
  }
}

/** The findings in their fixed order (resolution time, data quality, capacity); missing ones are left out. */
export function decisionFindings(data: PerfData, quick: string, period: Period): Finding[] {
  return [resolutionFinding(data), dataQualityFinding(data, period), capacityFinding(data, quick)]
    .filter((f): f is Finding => f !== null)
}

export const findingsTakeaway = (n: number, admin: boolean) =>
  `${countWord(n)} ${n === 1 ? 'finding' : 'findings'} from this period${admin ? ', each with the next step' : ''}.`
