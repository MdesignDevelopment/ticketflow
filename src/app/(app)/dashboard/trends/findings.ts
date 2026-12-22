/**
 * The Trends page's "Needs a decision" findings and the derived figures behind its sentences.
 * Pure functions over the loader's output (TrendsData): no I/O, safe on server and client, unit-tested.
 */
import type { MonthPoint, PartnerRow, TrendsData } from './types'
import { OTHER_PARTNERS, fmtN, fmtNum, fmtPct, joinNames } from './format'

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "September" for "2026-09". */
export const monthName = (ym: string) => MONTH_NAMES[Number(ym.slice(5, 7)) - 1]
/** "Sep" for "2026-09". */
export const monthShort = (ym: string) => MONTH_SHORT[Number(ym.slice(5, 7)) - 1]
/** Tooltip title: "September 2026", "December 2026 (in progress)". */
export const monthTitle = (m: MonthPoint) => `${monthName(m.month)} ${m.month.slice(0, 4)}${m.partial ? ' (in progress)' : ''}`

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
/** "Two" for 2; digits above twelve. */
export const countWord = (n: number) => WORDS[n] ?? fmtN(n)

/**
 * Axis labels for a month series: "Jan", "Feb" … and "Dec*" for the month in progress. When the series
 * crosses a year, the first month and every January carry the year ("Jan 27").
 */
export function monthAxisLabels(months: MonthPoint[]): string[] {
  const years = new Set(months.map(m => m.month.slice(0, 4)))
  return months.map((m, i) => {
    const withYear = years.size > 1 && (i === 0 || m.month.endsWith('-01'))
    return `${monthShort(m.month)}${withYear ? ` ${m.month.slice(2, 4)}` : ''}${m.partial ? '*' : ''}`
  })
}

/** Rounded to the nearest 0.1 (floating-point safe). */
const r1 = (n: number) => Math.round(n * 10) / 10

// ─── Partners ────────────────────────────────────────────────────────────────

/** A partner is flagged when it is more than this many points under the overall within-promise rate. */
export const FAR_BELOW_POINTS = 10

export interface WorstPartner {
  partner: string
  /** Tickets received from this partner in the period. */
  tickets: number
  withinPromisePct: number
  overallPct: number
  /** Overall minus this partner, in points (positive = under the average). */
  gap: number
  /** The lowest rate among the other named partners; null when there is no other. */
  nextWorstPct: number | null
  /** More than FAR_BELOW_POINTS under the average. */
  farBelow: boolean
}

/** The named partner (not "Other partners") with the lowest within-promise rate; null without data. */
export function worstPartner(partners: PartnerRow[], overallPct: number | null): WorstPartner | null {
  if (overallPct == null) return null
  const named = partners
    .filter((p): p is PartnerRow & { withinPromisePct: number } => p.partner !== OTHER_PARTNERS && p.withinPromisePct != null)
    .sort((a, b) => a.withinPromisePct - b.withinPromisePct || b.received.current - a.received.current)
  const worst = named[0]
  if (!worst) return null
  const gap = r1(overallPct - worst.withinPromisePct)
  return {
    partner: worst.partner,
    tickets: worst.received.current,
    withinPromisePct: worst.withinPromisePct,
    overallPct,
    gap,
    nextWorstPct: named[1]?.withinPromisePct ?? null,
    farBelow: gap > FAR_BELOW_POINTS,
  }
}

/** True when this partner's row is flagged "Far below average". */
export const isFarBelow = (pct: number | null, overallPct: number | null) =>
  pct != null && overallPct != null && overallPct - pct > FAR_BELOW_POINTS

// ─── Backlog ─────────────────────────────────────────────────────────────────

export interface BacklogTrend {
  /** Open at the end of the period's first month. */
  from: number
  /** Open now. */
  to: number
  /** yyyy-mm of the first month. */
  firstMonth: string
  /** Months in which received was NOT above resolved (the backlog did not grow from intake). */
  exceptions: string[]
  /** Months in which received was above resolved. */
  growthMonths: string[]
  months: number
  /** The next round hundred the backlog passes at the current pace, and when; null when not growing. */
  projection: { passes: number; when: string } | null
}

/** "early 2027" / "mid-2027" / "late 2027" for a yyyy-mm. */
export function roughWhen(ym: string): string {
  const y = ym.slice(0, 4)
  const m = Number(ym.slice(5, 7))
  return m <= 4 ? `early ${y}` : m <= 8 ? `mid-${y}` : `late ${y}`
}

function addMonthsYm(ym: string, n: number): string {
  const total = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** The open backlog over the period: start, now, the months intake beat resolution, and where the pace leads. */
export function backlogTrend(demand: TrendsData['demand']): BacklogTrend | null {
  const m = demand.monthly
  if (m.length === 0) return null
  const from = m[0].openAtEnd
  const to = demand.openNow
  const growthMonths = m.filter(x => x.received > x.resolved).map(x => x.month)
  const exceptions = m.filter(x => x.received <= x.resolved).map(x => x.month)

  let projection: BacklogTrend['projection'] = null
  // Pace: change per month from the first month's end to now (n − 1 month steps).
  const perMonth = m.length > 1 ? (to - from) / (m.length - 1) : 0
  if (perMonth > 0) {
    const passes = Math.floor(to / 100) * 100 + 100
    const monthsAhead = Math.ceil((passes - to) / perMonth)
    projection = { passes, when: roughWhen(addMonthsYm(m[m.length - 1].month, monthsAhead)) }
  }
  return { from, to, firstMonth: m[0].month, exceptions, growthMonths, months: m.length, projection }
}

// ─── Avoidable share: two phases ─────────────────────────────────────────────

export interface Split {
  /** Index of the first month of the second phase. */
  at: number
  before: number
  after: number
  /** Labels of the two phases: "Jan–Apr", "May–Dec". */
  beforeLabel: string
  afterLabel: string
  /** yyyy-mm where the second phase starts. */
  changeMonth: string
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const sse = (xs: number[]) => {
  const mu = mean(xs)
  return xs.reduce((a, x) => a + (x - mu) ** 2, 0)
}

/**
 * The best two-phase split of a monthly rate (least squared error, at least two months each side).
 * Null when there are fewer than four months with data or the two phases differ by under 3 points.
 */
export function twoPhaseSplit(months: (MonthPoint & { avoidablePct: number | null })[]): Split | null {
  if (months.length < 4 || months.some(m => m.avoidablePct == null)) return null
  const v = months.map(m => m.avoidablePct as number)
  let best: { at: number; err: number } | null = null
  for (let at = 2; at <= v.length - 2; at++) {
    const err = sse(v.slice(0, at)) + sse(v.slice(at))
    if (!best || err < best.err) best = { at, err }
  }
  if (!best) return null
  const before = mean(v.slice(0, best.at))
  const after = mean(v.slice(best.at))
  if (Math.abs(before - after) < 3) return null
  const span = (a: number, b: number) => `${monthShort(months[a].month)}–${monthShort(months[b].month)}`
  return {
    at: best.at,
    before,
    after,
    beforeLabel: span(0, best.at - 1),
    afterLabel: span(best.at, months.length - 1),
    changeMonth: months[best.at].month,
  }
}

// ─── Decision cards ──────────────────────────────────────────────────────────

export type FindingKey = 'capacity' | 'partner' | 'escalation' | 'documentation'

export interface Finding {
  key: FindingKey
  eyebrow: string
  icon: 'clock' | 'triangle-alert' | 'arrow-up-right' | 'file-text'
  /** The icon tile turns red (status-no) for an alarm. */
  alarm: boolean
  title: string
  text: string
  action: { label: string; href: string }
}

/** "in every month except March and September" / "in 7 of 12 months" / "in every month". */
function monthsPhrase(exceptions: string[], total: number): string {
  if (exceptions.length === 0) return 'in every month'
  if (exceptions.length <= 3) return `in every month except ${joinNames(exceptions.map(monthName))}`
  return `in ${fmtN(total - exceptions.length)} of ${fmtN(total)} months`
}

export function capacityFinding(demand: TrendsData['demand']): Finding | null {
  const b = backlogTrend(demand)
  if (!b) return null
  const base = { key: 'capacity' as const, eyebrow: 'Capacity', icon: 'clock' as const, alarm: false, action: { label: 'Plan L1 capacity', href: '/admin/internal-dashboard' } }
  if (b.to > b.from) {
    const pace = b.projection ? ` At this pace the backlog passes ${fmtN(b.projection.passes)} by ${b.projection.when}.` : ''
    return {
      ...base,
      title: `The backlog grew from ${fmtN(b.from)} to ${fmtN(b.to)}`,
      text: `Intake beat resolution ${monthsPhrase(b.exceptions, b.months)}.${pace}`,
    }
  }
  if (b.to < b.from) {
    return {
      ...base,
      title: `The backlog fell from ${fmtN(b.from)} to ${fmtN(b.to)}`,
      text: `Resolution kept up with intake ${monthsPhrase(b.growthMonths, b.months)}. Keep the current capacity.`,
    }
  }
  return {
    ...base,
    title: `The backlog held at ${fmtN(b.to)}`,
    text: `Intake beat resolution in ${fmtN(b.growthMonths.length)} of ${fmtN(b.months)} months, and the team caught up.`,
  }
}

export function partnerFinding(partners: PartnerRow[], overallPct: number | null): Finding | null {
  const w = worstPartner(partners, overallPct)
  if (!w) return null
  const others = w.nextWorstPct == null ? '' : ` Every other named partner is at ${fmtPct(w.nextWorstPct)} or better.`
  const figures = `${fmtPct(w.withinPromisePct)} within promise on ${fmtN(w.tickets)} tickets, against ${fmtPct(w.overallPct)} overall.`
  const points = Math.round(w.gap)
  const behind = points >= 1
  return {
    key: 'partner',
    eyebrow: 'Partner',
    icon: 'triangle-alert',
    alarm: w.farBelow,
    title: behind
      ? `${w.partner} is ${fmtN(points)} ${points === 1 ? 'point' : 'points'} under the promise`
      : 'Every partner is close to the promise',
    text: behind ? `${figures}${others}` : `Lowest is ${w.partner}: ${figures}`,
    action: { label: `Review ${w.partner} tickets`, href: `/dashboard/partners/${encodeURIComponent(w.partner)}` },
  }
}

export function escalationFinding(promise: TrendsData['promise']): Finding | null {
  const { escalated, l2MedianDays, promiseDays } = promise
  if (escalated.current.of === 0) return null
  const base = { key: 'escalation' as const, eyebrow: 'Escalation', icon: 'arrow-up-right' as const, alarm: false, action: { label: 'Set an L2 turnaround target', href: '/admin/settings' } }
  const went = `${fmtN(escalated.current.count)} ${escalated.current.count === 1 ? 'ticket' : 'tickets'} (${fmtPct(escalated.current.pct)}) went to L2.`
  if (l2MedianDays == null) {
    return { ...base, title: 'No L2 ticket was resolved yet', text: `${went} None came back resolved in this period.` }
  }
  const days = `${fmtNum(l2MedianDays)} ${l2MedianDays === 1 ? 'day' : 'days'}`
  return {
    ...base,
    title: `L2 takes ${days} at the median`,
    text: l2MedianDays > promiseDays
      ? `${went} These are the main reason tickets miss the ${promiseDays}-day promise.`
      : `${went} L2 resolves them within the ${promiseDays}-day promise.`,
  }
}

export function documentationFinding(avoidable: TrendsData['avoidable']): Finding {
  const { docsToWrite, docsWritten, docPriorities } = avoidable
  const [first, second] = docPriorities
  const written = docsWritten === 0 ? 'none written yet' : `${fmtN(docsWritten)} written`
  const title = docsToWrite === 0
    ? 'No doc pages left to write'
    : `${fmtN(docsToWrite)} doc ${docsToWrite === 1 ? 'page' : 'pages'} to write, ${written}`
  let text = 'No ticket in this period could have been avoided with the existing docs.'
  if (first) {
    text = `Start with ${first.topic}: ${fmtN(first.avoidable)} avoidable ${first.avoidable === 1 ? 'ticket' : 'tickets'}, ${fmtPct(first.avoidablePct)} of that topic.`
    if (second) text += ` Then ${second.topic} (${fmtN(second.avoidable)}).`
  }
  return { key: 'documentation', eyebrow: 'Documentation', icon: 'file-text', alarm: false, title, text, action: { label: 'Assign doc pages', href: '/library' } }
}

/** The four findings in their fixed order (capacity, partner, escalation, documentation); missing ones are left out. */
export function decisionFindings(data: TrendsData): Finding[] {
  return [
    capacityFinding(data.demand),
    partnerFinding(data.sources.partners, data.promise.withinPromise.current.pct),
    escalationFinding(data.promise),
    documentationFinding(data.avoidable),
  ].filter((f): f is Finding => f !== null)
}

// ─── Page head ───────────────────────────────────────────────────────────────

/** "1 Jan – 17 Dec 2026" (year once when both ends share it), "1 Dec 2025 – 17 Dec 2026" otherwise. */
export function compactRange(from: string, to: string): string {
  const day = (ymd: string) => `${Number(ymd.slice(8, 10))} ${monthShort(ymd)}`
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${day(from)} – ${day(to)} ${to.slice(0, 4)}`
    : `${day(from)} ${from.slice(0, 4)} – ${day(to)} ${to.slice(0, 4)}`
}

/** The line under the page title: the selected period, and what it is compared with. */
export function periodLine(data: Pick<TrendsData, 'period' | 'hasComparison' | 'firstMonth'>): string {
  const { current, previous } = data.period
  if (!current.from || !current.to) return `Since ${monthName(data.firstMonth)} ${data.firstMonth.slice(0, 4)}. No earlier period to compare.`
  const range = compactRange(current.from, current.to)
  if (data.hasComparison && previous?.from && previous.to) return `${range}. Compared with ${compactRange(previous.from, previous.to)}.`
  return `${range}. No complete earlier period to compare yet.`
}
