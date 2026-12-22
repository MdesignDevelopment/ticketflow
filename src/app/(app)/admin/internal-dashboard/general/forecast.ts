/**
 * "Six-month backlog forecast": where the open backlog goes, as now and under each decision.
 *
 * The backlog moves by what comes in minus what goes out, so the model forecasts the flows, then rolls the
 * backlog forward from today:   B(h) = B(h−1) + In(h) − OutL1(h) − OutL2(h)
 *
 * Each flow X (tickets received, closed by L1, closed by L2) is forecast per month as
 *
 *   X(h) = level × trend(h) × season(month) × businessDays(month)
 *
 *  1. Per business day. Every month is divided by its Belgian business days, so short months (Christmas,
 *     public holidays) are low by the calendar alone.
 *  2. Season. What the calendar doesn't explain (a summer lull, staff holidays) is a seasonal index per
 *     calendar month: each month's daily rate against the average of the months around it (±6), averaged
 *     over the years seen, pulled towards 1 when a month has been seen only once (k / (k + 1)), and kept
 *     within 0.7–1.3. Months not seen yet count as 1, and so does every month of a flow too small to show
 *     a season (under 30 a month: L2 closures). The first month of history is left out: it rarely starts on the 1st.
 *  3. Level. The average deseasonalised daily rate over the last six complete months.
 *  4. Trend. The growth between the six months before and the last six: g = (level / previous)^(1/6) − 1
 *     a month, capped at ±3%, and damped (0.6 per month) so it fades instead of compounding.
 *  5. Range. 80% of outcomes, as now: ±1.28 × σ × √h, σ the spread of the monthly net flow (in − out) over
 *     the last twelve complete months.
 *
 * Scenarios change one flow and nothing else: L2 back to its previous pace (the six months before), and
 * the subcontractor escalating most above the average brought to the average rate (each escalation
 * avoided is solved at L1 instead of joining the L2 queue). "Both" applies the two together.
 */
import type { GeneralData, MonthFlow } from './types'

export const HORIZON = 6
export const WINDOW = 6
export const MAX_GROWTH = 0.03
export const DAMPING = 0.6
export const SEASON_MIN = 0.7
export const SEASON_MAX = 1.3
/** A flow needs this many tickets a month on average before it gets a seasonal index. */
export const SEASON_MIN_VOLUME = 30
const Z80 = 1.28

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const calMonth = (ym: string) => Number(ym.slice(5, 7))

/** yyyy-mm, n months after `ym`. */
export function addMonths(ym: string, n: number): string {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** Belgian business days per month, for months the history doesn't hold yet. */
export type BusinessDays = (ym: string) => number

type Flow = (m: MonthFlow) => number
export const FLOWS = {
  in: (m: MonthFlow) => m.received,
  outL1: (m: MonthFlow) => m.resolved - m.resolvedL2,
  outL2: (m: MonthFlow) => m.resolvedL2,
} satisfies Record<string, Flow>

const daily = (m: MonthFlow, f: Flow) => f(m) / Math.max(1, m.businessDays)

/** Seasonal index per calendar month (1–12) for one flow, from the complete months. */
export function seasonalIndex(complete: MonthFlow[], f: Flow): Map<number, number> {
  if (mean(complete.map(f)) < SEASON_MIN_VOLUME) return new Map()
  const rates = complete.map(m => daily(m, f))
  const ratios = new Map<number, number[]>()
  complete.forEach((m, i) => {
    const around = rates.slice(Math.max(0, i - 6), i + 7)
    const local = mean(around)
    if (local <= 0) return
    const c = calMonth(m.month)
    ratios.set(c, [...(ratios.get(c) ?? []), rates[i] / local])
  })
  const index = new Map<number, number>()
  for (const [c, rs] of ratios) {
    const k = rs.length
    index.set(c, clamp(1 + (mean(rs) - 1) * (k / (k + 1)), SEASON_MIN, SEASON_MAX))
  }
  return index
}

export interface FlowModel {
  /** Deseasonalised per business day, last six complete months. */
  level: number
  /** The same, the six months before; null without enough history. */
  previous: number | null
  /** Monthly growth, capped. */
  growth: number
  season: Map<number, number>
}

export function flowModel(complete: MonthFlow[], f: Flow): FlowModel {
  const season = seasonalIndex(complete, f)
  const deseason = (m: MonthFlow) => daily(m, f) / (season.get(calMonth(m.month)) ?? 1)
  const cur = complete.slice(-WINDOW)
  const prev = complete.slice(-2 * WINDOW, -WINDOW)
  const level = mean(cur.map(deseason))
  const previous = prev.length >= 3 ? mean(prev.map(deseason)) : null
  const growth = previous && previous > 0 && level > 0 ? clamp((level / previous) ** (1 / WINDOW) - 1, -MAX_GROWTH, MAX_GROWTH) : 0
  return { level, previous, growth, season }
}

/** The flow in month `ym`, h months ahead, over `days` business days. */
export function project(model: FlowModel, ym: string, h: number, days: number, level = model.level): number {
  let exponent = 0
  for (let i = 1; i <= h; i++) exponent += DAMPING ** i
  return level * (1 + model.growth) ** exponent * (model.season.get(calMonth(ym)) ?? 1) * days
}

export type ScenarioKey = 'asNow' | 'l2' | 'both'
export interface Scenario { key: ScenarioKey; values: number[] }

export interface Forecast {
  /** Actual backlog: the last complete month ends, then today. */
  actual: { month: string; value: number; today: boolean }[]
  /** The next HORIZON months (yyyy-mm); each value is the backlog at that month's end. */
  months: string[]
  scenarios: Scenario[]
  /** Backlog today: the "held flat" line. */
  flat: number
  /** Average monthly growth of the backlog, as now: the extra closures needed to hold it flat. */
  gap: number
  /** Extra L2 closures a month at the previous pace; null when L2 is not slower. */
  l2Extra: number | null
  l2Pace: { previous: number; now: number } | null
  /** The subcontractor brought to the average escalation rate; null when none stands out. */
  escalation: { name: string; rate: number; average: number; perMonth: number } | null
  /** 80% range of the backlog at the horizon, as now. */
  range: { low: number; high: number } | null
  /** The first month of the last six complete ones (the trend's base). */
  since: string
}

/** Escalating at least this many times the average, on enough tickets, to be the escalation scenario. */
const ESC_FACTOR = 1.5
const ESC_MIN_TICKETS = 30

export function forecast(data: Pick<GeneralData, 'months' | 'backlogNow' | 'subcos' | 'today'>, businessDays: BusinessDays): Forecast | null {
  // Complete months, without the first month of history (the data rarely starts on the 1st).
  const complete = data.months.filter(m => !m.partial).slice(1)
  if (complete.length < WINDOW) return null
  const current = data.months.find(m => m.partial)
  const thisMonth = current?.month ?? data.today.slice(0, 7)

  const fIn = flowModel(complete, FLOWS.in)
  const fL1 = flowModel(complete, FLOWS.outL1)
  const fL2 = flowModel(complete, FLOWS.outL2)

  // L2 back to its previous pace, when it has slowed by more than 5%.
  const l2Faster = fL2.previous != null && fL2.previous > fL2.level * 1.05 ? fL2.previous : null

  // The subcontractor with the most escalations above the average rate.
  const total = sum(data.subcos.map(x => x.total))
  const avgRate = total ? sum(data.subcos.map(x => x.escalated)) / total : 0
  const worst = data.subcos
    .filter(x => x.total >= ESC_MIN_TICKETS && x.escalated / x.total > avgRate * ESC_FACTOR)
    .map(x => ({ ...x, excess: x.escalated - avgRate * x.total }))
    .sort((a, b) => b.excess - a.excess)[0]
  const months6 = Math.min(WINDOW, complete.length)
  const escalation = worst
    ? { name: worst.name, rate: (worst.escalated / worst.total) * 100, average: avgRate * 100, perMonth: worst.excess / months6 }
    : null

  // Roll the backlog forward. Step 1 also covers the rest of the current month.
  const months = Array.from({ length: HORIZON }, (_, i) => addMonths(thisMonth, i + 1))
  const steps = months.map((ym, i) => {
    const h = i + 1
    const parts: { ym: string; h: number; days: number }[] = [{ ym, h, days: businessDays(ym) }]
    if (i === 0 && current) parts.unshift({ ym: current.month, h: 0, days: Math.max(0, current.businessDays - current.businessDaysElapsed) })
    const flow = (model: FlowModel, level?: number) => sum(parts.map(p => project(model, p.ym, p.h, p.days, level)))
    // Months' worth in this step: one, plus the rest of the current month in step 1.
    const span = sum(parts.map(p => p.days / Math.max(1, p.ym === current?.month ? current.businessDays : businessDays(p.ym))))
    return {
      net: flow(fIn) - flow(fL1) - flow(fL2),
      l2: l2Faster != null ? flow(fL2, l2Faster) - flow(fL2) : 0,
      esc: escalation ? escalation.perMonth * span : 0,
    }
  })
  const roll = (cut: (s: (typeof steps)[number]) => number) => {
    let b = data.backlogNow
    return steps.map(s => (b = Math.max(0, b + s.net - cut(s))))
  }
  const scenarios: Scenario[] = [{ key: 'asNow', values: roll(() => 0) }]
  if (l2Faster != null) scenarios.push({ key: 'l2', values: roll(s => s.l2) })
  if (escalation) scenarios.push({ key: 'both', values: roll(s => s.l2 + s.esc) })

  // Spread of the monthly net flow over the last twelve complete months.
  const nets = complete.slice(-2 * WINDOW).map(m => FLOWS.in(m) - FLOWS.outL1(m) - FLOWS.outL2(m))
  const sd = nets.length >= 4 ? Math.sqrt(sum(nets.map(n => (n - mean(nets)) ** 2)) / (nets.length - 1)) : null
  const end = scenarios[0].values[HORIZON - 1]
  const spread = sd != null ? Z80 * sd * Math.sqrt(HORIZON) : null

  const avgDays = mean(months.map(businessDays))
  return {
    actual: [
      ...complete.slice(-(WINDOW - 1)).map(m => ({ month: m.month, value: m.backlogEnd, today: false })),
      { month: thisMonth, value: data.backlogNow, today: true },
    ],
    months,
    scenarios,
    flat: data.backlogNow,
    gap: mean(steps.map(s => s.net)),
    l2Extra: l2Faster != null ? mean(steps.map(s => s.l2)) : null,
    l2Pace: l2Faster != null && fL2.previous != null ? { previous: fL2.previous * avgDays, now: fL2.level * avgDays } : null,
    escalation,
    range: spread != null ? { low: Math.max(0, end - spread), high: end + spread } : null,
    since: complete[complete.length - WINDOW].month,
  }
}
