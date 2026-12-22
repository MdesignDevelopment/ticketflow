/**
 * The General tab's comparison, sentences and forecast wording. Pure functions over GeneralData, unit-tested.
 * The forecast formula itself is in ./forecast.ts.
 */
import { fmtN, fmtNum, joinNames } from '@/app/(app)/dashboard/trends/format'
import type { GeneralData, MonthFlow, TicketFlow } from './types'
import { HORIZON, type Forecast } from './forecast'

export type Period = { from: string; to: string }

const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthLong = (ym: string) => MONTH_LONG[Number(ym.slice(5, 7)) - 1]
export const monthShort = (ym: string) => MONTH_SHORT[Number(ym.slice(5, 7)) - 1]

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)
const r1 = (n: number) => Math.round(n * 10) / 10

// ─── Half-on-half performance ──────────────────────────────────────────

export interface Halves {
  a: MonthFlow[]
  b: MonthFlow[]
  /** "Jan–Jun" */
  aLabel: string
  bLabel: string
  /** "January to June" */
  aLong: string
  bLong: string
  /** The month in progress inside the period, left out; null when none. */
  leftOut: string | null
}

const span = (ms: MonthFlow[], names: (ym: string) => string, sep: string) => {
  const a = ms[0].month
  const b = ms[ms.length - 1].month
  const y = (ym: string) => (ms[0].month.slice(0, 4) !== ms[ms.length - 1].month.slice(0, 4) ? ` ${ym.slice(2, 4)}` : '')
  return a === b ? `${names(a)}${y(a)}` : `${names(a)}${y(a)}${sep}${names(b)}${y(b)}`
}

/** The complete months inside the period, split in two: the first half gets the extra month. */
export function halves(data: Pick<GeneralData, 'months'>, period: Period): Halves | null {
  const inside = data.months.filter(m => m.month >= period.from.slice(0, 7) && m.month <= period.to.slice(0, 7))
  // A month counts when the period holds all of it: the first month only if the period starts on the 1st.
  const full = inside.filter(m => !m.partial && (m.month !== period.from.slice(0, 7) || period.from.endsWith('-01')))
  if (full.length < 2) return null
  const cut = Math.ceil(full.length / 2)
  const a = full.slice(0, cut)
  const b = full.slice(cut)
  const partial = inside.find(m => m.partial)
  return {
    a, b,
    aLabel: span(a, monthShort, '–'), bLabel: span(b, monthShort, '–'),
    aLong: span(a, monthLong, ' to '), bLong: span(b, monthLong, ' to '),
    leftOut: partial ? monthLong(partial.month) : null,
  }
}

export type Verdict = 'worse' | 'flat' | 'better'
export type MetricLink = { label: string; tab?: string; href?: string }

export interface Metric {
  key: 'promise' | 'received' | 'escalations' | 'closedL2' | 'avoidable' | 'backlog'
  title: string
  a: number
  b: number
  aLabel: string
  bLabel: string
  unit: '%' | ''
  verdict: Verdict
  note: string
  link: MetricLink
}

/** "about a quarter", "about half"… of a relative change (0.25). */
export function changeWords(r: number): string {
  const x = Math.abs(r)
  if (x >= 0.2 && x < 0.3) return 'about a quarter'
  if (x >= 0.3 && x < 0.4) return 'about a third'
  if (x >= 0.4 && x < 0.6) return 'about half'
  if (x >= 0.9 && x < 1.1 && r > 0) return 'about double'
  return `about ${fmtN(Math.round(x * 100))}%`
}

const TRENDS: MetricLink = { label: 'Trends', href: '/dashboard/trends' }
const ESCALATIONS: MetricLink = { label: 'Escalations', tab: 'Escalations' }

/** Flat within 5% for counts and within 1 point for rates; else better or worse by `upIsGood`. */
function verdictOf(a: number, b: number, rate: boolean, upIsGood: boolean): Verdict {
  const flat = rate ? Math.abs(b - a) < 1 : a === 0 ? b === 0 : Math.abs(b - a) / a < 0.05
  if (flat) return 'flat'
  return (b > a) === upIsGood ? 'better' : 'worse'
}

export function compare(data: GeneralData, h: Halves): Metric[] {
  const perMonth = (ms: MonthFlow[], f: (m: MonthFlow) => number) => r1(mean(ms.map(f)))
  const pooled = (ms: MonthFlow[], part: (m: MonthFlow) => number, whole: (m: MonthFlow) => number) => {
    const w = sum(ms.map(whole))
    return w ? r1((sum(ms.map(part)) / w) * 100) : 0
  }
  const base = { aLabel: h.aLabel, bLabel: h.bLabel }
  const firstHalf = h.a.length === h.b.length || h.a.length === h.b.length + 1 ? 'the first-half pace' : `the ${h.aLabel} pace`

  const promiseA = pooled(h.a, m => m.withinPromise, m => m.timed)
  const promiseB = pooled(h.b, m => m.withinPromise, m => m.timed)
  const recA = perMonth(h.a, m => m.received)
  const recB = perMonth(h.b, m => m.received)
  const escA = perMonth(h.a, m => m.escalated)
  const escB = perMonth(h.b, m => m.escalated)
  const l2A = perMonth(h.a, m => m.resolvedL2)
  const l2B = perMonth(h.b, m => m.resolvedL2)
  const avA = pooled(h.a, m => m.avoidable, m => m.received)
  const avB = pooled(h.b, m => m.avoidable, m => m.received)
  const lastA = h.a[h.a.length - 1]

  const recV = verdictOf(recA, recB, false, false)
  const escV = verdictOf(escA, escB, false, false)
  const l2V = verdictOf(l2A, l2B, false, true)
  const avV = verdictOf(avA, avB, true, false)
  const ratio = l2A > 0 ? l2B / l2A : 0
  return [
    {
      ...base, key: 'promise', title: 'Within promise', a: promiseA, b: promiseB, unit: '%',
      verdict: verdictOf(promiseA, promiseB, true, true),
      note: `Resolved within ${fmtN(data.promiseDays)} business ${data.promiseDays === 1 ? 'day' : 'days'}`, link: ESCALATIONS,
    },
    {
      ...base, key: 'received', title: 'Tickets received a month', a: recA, b: recB, unit: '', verdict: recV,
      note: recV === 'flat' ? 'Demand did not grow' : `Demand ${recB > recA ? 'grew' : 'fell'} by ${changeWords((recB - recA) / recA)}`, link: TRENDS,
    },
    {
      ...base, key: 'escalations', title: 'Escalations a month', a: escA, b: escB, unit: '', verdict: escV,
      note: escV === 'flat' ? 'About the same' : `${escB > escA ? 'Up' : 'Down'} by ${changeWords(escA ? (escB - escA) / escA : 1)}`, link: ESCALATIONS,
    },
    {
      ...base, key: 'closedL2', title: 'Closed by L2 a month', a: l2A, b: l2B, unit: '', verdict: l2V,
      note: l2V === 'flat' ? `Same as ${firstHalf}`
        : ratio >= 0.4 && ratio < 0.6 ? `Half ${firstHalf}`
        : ratio >= 1.8 && ratio < 2.2 ? `Double ${firstHalf}`
        : `${l2B > l2A ? 'Up' : 'Down'} by ${changeWords(ratio - 1)} on ${firstHalf}`,
      link: ESCALATIONS,
    },
    {
      ...base, key: 'avoidable', title: 'Avoidable share', a: avA, b: avB, unit: '%', verdict: avV,
      note: avV === 'flat' ? 'As many tickets the docs already answer'
        : avB < avA ? `${avB < avA / 2 ? 'Far fewer' : 'Fewer'} tickets the docs already answer`
        : `${avB > avA * 2 ? 'Far more' : 'More'} tickets the docs already answer`,
      link: TRENDS,
    },
    {
      key: 'backlog', title: 'Open backlog', a: lastA.backlogEnd, b: data.backlogNow, unit: '',
      aLabel: `End of ${monthLong(lastA.month)}`, bLabel: 'Today',
      verdict: verdictOf(lastA.backlogEnd, data.backlogNow, false, false),
      note: `End of ${monthLong(lastA.month)} against today`, link: TRENDS,
    },
  ]
}

export const tally = (ms: Metric[]) => ({
  worse: ms.filter(m => m.verdict === 'worse').length,
  flat: ms.filter(m => m.verdict === 'flat').length,
  better: ms.filter(m => m.verdict === 'better').length,
})

export function compareTakeaway(h: Halves): string {
  return `Monthly averages for ${h.aLong} against ${h.bLong}.${h.leftOut ? ` ${h.leftOut} is left out until it is complete.` : ''}`
}

// ─── Head ────────────────────────────────────────────────────────────────────

/** "Demand held steady in 2026. The backlog still grew, because tickets now leave the queue more slowly." */
export function headline(data: GeneralData, h: Halves | null, quick: string, period: Period): string {
  if (!h) return 'Not enough complete months in this period to compare.'
  const when = quick === 'year' ? `in ${period.from.slice(0, 4)}` : quick === 'all' ? 'over time' : 'in this period'
  const ms = compare(data, h)
  const rec = ms.find(m => m.key === 'received')!
  const bl = ms.find(m => m.key === 'backlog')!
  const outA = mean(h.a.map(m => m.resolved))
  const outB = mean(h.b.map(m => m.resolved))
  const demand = rec.verdict === 'flat' ? `Demand held steady ${when}.` : `Demand ${rec.b > rec.a ? 'grew' : 'fell'} ${when}.`
  if (bl.verdict === 'flat') return `${demand} The backlog held steady.`
  if (bl.b > bl.a) {
    if (rec.b > rec.a && rec.verdict !== 'flat') return `${demand} The backlog grew with it.`
    return `${demand} The backlog still grew${outB < outA ? ', because tickets now leave the queue more slowly' : ''}.`
  }
  return `${demand} The backlog shrank${outB > outA ? ', because tickets now leave the queue faster' : ''}.`
}

// ─── Ticket flow,ticket is now ───────────────────────────────────────────────

export const flowTitle = (quick: string, period: Period) =>
  quick === 'year' ? `Ticket flow, ${period.from.slice(0, 4)}` : 'Ticket flow'

export function flowTakeaway(f: TicketFlow): string {
  if (f.received === 0) return 'No tickets in this period.'
  const kept = f.received - f.sentL2
  const l1 = kept ? f.solvedL1 / kept : 1
  const first = l1 >= 0.95 ? 'L1 closes almost everything it keeps.' : `L1 has closed ${fmtN(Math.round(l1 * 100))}% of what it keeps.`
  if (f.sentL2 === 0) return `${first} Nothing went to L2.`
  const waiting = f.waitingL2 / f.sentL2
  const small = f.sentL2 / f.received < 0.2 ? 'the small stream sent to L2' : 'what is sent to L2'
  const part = waiting > 0.5 ? 'more than half of it is still waiting'
    : waiting > 0.25 ? `${fmtN(Math.round(waiting * 100))}% of it is still waiting`
    : null
  return part ? `${first} What gets stuck is ${small}: ${part}.` : `${first} L2 has closed most of what it received.`
}

// ─── Six-month backlog forecast─────────────────────────────────────────────────────

/** "June 2027" */
export const horizonMonth = (f: Forecast) => `${monthLong(f.months[HORIZON - 1])} ${f.months[HORIZON - 1].slice(0, 4)}`
const endOf = (f: Forecast, key: string) => f.scenarios.find(s => s.key === key)?.values[HORIZON - 1] ?? null

export function forecastTakeaway(f: Forecast): string {
  const lead = `Where the open backlog goes by ${horizonMonth(f)} under each decision.`
  const asNow = endOf(f, 'asNow')!
  if (asNow <= f.flat) return `${lead} It stops growing as things are.`
  const best = f.scenarios[f.scenarios.length - 1]
  if (best.key === 'asNow') return `${lead} No single change stands out in the figures.`
  const end = best.values[HORIZON - 1]
  const both = f.scenarios.length > 2
  return end > f.flat
    ? `${lead} ${both ? 'Neither fix stops the growth, even with both together.' : 'The fix slows the growth but does not stop it.'}`
    : `${lead} ${both ? 'Together, the two fixes stop the growth.' : 'The fix stops the growth.'}`
}

export const SCENARIO_COLORS: Record<string, string> = {
  asNow: 'var(--chart-4)',
  l2: 'var(--chart-2)',
  both: 'var(--chart-1)',
}

export function scenarioLabel(f: Forecast, key: string): string {
  if (key === 'asNow') return 'As now'
  if (key === 'l2') return 'L2 back to its first-half pace'
  return f.l2Extra != null ? `Plus ${f.escalation?.name} at the average rate` : `${f.escalation?.name} at the average rate`
}

export interface ScenarioCard { key: string; title: string; text: string; link: MetricLink }

export function scenarioCards(f: Forecast): ScenarioCard[] {
  const gap = Math.round(f.gap)
  const since = monthLong(f.since)
  const asNow = endOf(f, 'asNow')!
  const range = f.range ? ` By ${horizonMonth(f)}: ${fmtN(Math.round(asNow))}, likely between ${fmtN(Math.round(f.range.low))} and ${fmtN(Math.round(f.range.high))}.` : ''
  const cards: ScenarioCard[] = [{
    key: 'asNow',
    title: 'As now',
    text: gap > 0
      ? `The backlog keeps growing by about ${fmtN(gap)} tickets a month, on the trend since ${since}.${range}`
      : `The backlog shrinks by about ${fmtN(-gap)} tickets a month, on the trend since ${since}.${range}`,
    link: TRENDS,
  }]
  if (f.l2Pace && f.l2Extra != null) {
    cards.push({
      key: 'l2', title: scenarioLabel(f, 'l2'),
      text: `L2 closes about ${fmtN(Math.round(f.l2Extra))} more tickets a month: ${fmtNum(r1(f.l2Pace.previous))} instead of ${fmtNum(r1(f.l2Pace.now))}.`,
      link: ESCALATIONS,
    })
  }
  if (f.escalation) {
    const e = f.escalation
    cards.push({
      key: 'both', title: scenarioLabel(f, 'both'),
      text: `About ${fmtN(Math.max(1, Math.round(e.perMonth)))} fewer escalations a month: ${e.name}'s ${fmtN(Math.round(e.rate))}% brought to ${fmtNum(r1(e.average))}%.`,
      link: { label: 'Partners', tab: 'Partners' },
    })
  }
  return cards
}

/** The saffron tile: the closures a month that would hold the backlog flat, and what the fixes cover. */
export function holdFlat(f: Forecast): { value: string; unit: string; text: string } {
  const gap = Math.round(f.gap)
  const since = monthLong(f.since)
  if (gap <= 0) {
    return { value: fmtN(gap), unit: 'tickets a month, the backlog shrinks', text: `More tickets are closed than come in, on the trend since ${since}.` }
  }
  const fixes = (f.l2Extra ?? 0) + (f.escalation?.perMonth ?? 0)
  const names = joinNames([...(f.l2Extra != null ? ['the L2 pace'] : []), ...(f.escalation ? [`${f.escalation.name}'s escalations`] : [])])
  const cover = fixes > 0
    ? ` ${f.l2Extra != null && f.escalation ? 'The two fixes together cover' : `Fixing ${names} covers`} about ${fmtN(Math.max(1, Math.round(fixes)))} of it.`
    : ''
  return {
    value: `+${fmtN(gap)}`,
    unit: 'more closures a month, across L1 and L2',
    text: `That is the gap between tickets coming in and tickets closed, on the trend since ${since} and the season ahead.${cover}`,
  }
}
