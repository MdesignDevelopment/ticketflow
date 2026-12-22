import { describe, it, expect } from 'vitest'
import { partyDecisions } from './analyser'
import { buildGeneralData, businessDaysIn, monthEnd, type GeneralRow } from './build'
import { DAMPING, MAX_GROWTH, addMonths, flowModel, forecast, project, seasonalIndex, FLOWS } from './forecast'
import { changeWords, compare, flowTakeaway, forecastTakeaway, halves, headline, holdFlat, scenarioCards, tally } from './model'
import type { GeneralData, MonthFlow, Party } from './types'

const workingDays = (ym: string) => businessDaysIn(`${ym}-01`, monthEnd(ym))

// ─── build ───────────────────────────────────────────────────────────────────

const at = (ymd: string) => new Date(`${ymd}T10:00:00Z`)
const row = (start: string, status: string, end: string | null = null, over: Partial<GeneralRow> = {}): GeneralRow => ({
  start: at(start), end: end ? at(end) : null, status, canUserSolve: null, documentationStatus: null, subcontractor: 'UNIT-T', designPartner: 'BYON', isOutlier: false, ...over,
})

describe('buildGeneralData', () => {
  const rows = [
    row('2026-01-05', 'DONE', '2026-01-06'),
    row('2026-01-20', 'DONE_BY_L2', '2026-02-10'),
    row('2026-01-21', 'ESCALATED_TO_L2'),
    row('2026-02-02', 'IN_PROGRESS', null, { canUserSolve: 'YES', documentationStatus: 'ALREADY_EXISTS', subcontractor: 'unit-t ' }),
    row('2026-02-03', 'DONE', null),
  ]
  const d = buildGeneralData(rows, { from: '2026-01-01', to: '2026-03-10' }, '2026-03-10')

  it('counts monthly flows: received by start, resolved by end, escalations by start', () => {
    const [jan, feb, mar] = d.months
    expect(d.months.map(m => m.month)).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(jan).toMatchObject({ received: 3, resolved: 1, resolvedL2: 0, escalated: 2, timed: 1, withinPromise: 1, partial: false })
    expect(feb).toMatchObject({ received: 2, resolved: 1, resolvedL2: 1, avoidable: 1 })
    expect(mar.partial).toBe(true)
  })
  it('reconstructs the backlog at each month end (resolved without a date counts as closed)', () => {
    expect(d.months.map(m => m.backlogEnd)).toEqual([2, 2, 2])
    expect(d.backlogNow).toBe(2)
  })
  it('where the period tickets are now', () => {
    expect(d.flow).toEqual({ received: 5, solvedL1: 2, sentL2: 2, solvedL2: 1, waitingL2: 1, openL1: 1 })
  })
  it('merges subcontractor spellings', () => {
    expect(d.subcos).toEqual([{ name: 'UNIT-T', total: 5, escalated: 2 }])
  })
  it('counts Belgian business days', () => {
    expect(businessDaysIn('2026-12-01', '2026-12-31')).toBe(22)
    expect(businessDaysIn('2026-05-01', '2026-05-31')).toBe(18)
  })
})

// ─── forecast ────────────────────────────────────────────────────────────────

/** Complete months from Apr 2025; `fn` gives received / resolved / L2 per month. */
function history(n: number, fn: (i: number, ym: string) => Partial<MonthFlow>, backlogNow = 200): GeneralData {
  let backlog = 50
  const months: MonthFlow[] = Array.from({ length: n }, (_, i) => {
    const ym = addMonths('2025-04', i)
    const m: MonthFlow = {
      month: ym, partial: i === n - 1, businessDays: workingDays(ym), businessDaysElapsed: i === n - 1 ? 10 : workingDays(ym),
      received: 200, resolved: 190, resolvedL2: 10, escalated: 20, timed: 180, withinPromise: 170, avoidable: 20, backlogEnd: 0,
      ...fn(i, ym),
    }
    backlog += m.received - m.resolved
    return { ...m, backlogEnd: backlog }
  })
  return {
    today: `${months[n - 1].month}-15`, promiseDays: 3, months, backlogNow,
    flow: { received: 0, solvedL1: 0, sentL2: 0, solvedL2: 0, waitingL2: 0, openL1: 0 },
    subcos: [{ name: 'UNIT-T', total: 100, escalated: 36 }, { name: 'CIRCET', total: 220, escalated: 22 }, { name: 'BESIX', total: 140, escalated: 20 }],
    parties: [],
  }
}

describe('forecast', () => {
  it('needs six complete months after the first', () => {
    expect(forecast(history(6, () => ({})), workingDays)).toBeNull()
  })
  it('seasonal index: a month low beyond its working days shows below 1, shrunk when seen once', () => {
    const d = history(21, (_, ym) => (ym.endsWith('-08') ? { received: 120 } : {}))
    const s = seasonalIndex(d.months.filter(m => !m.partial).slice(1), FLOWS.in)
    expect(s.get(8)!).toBeLessThan(0.85)
    expect(s.get(8)!).toBeGreaterThanOrEqual(0.7)
  })
  it('small flows get no season', () => {
    const d = history(21, () => ({}))
    expect(seasonalIndex(d.months.filter(m => !m.partial), FLOWS.outL2).size).toBe(0)
  })
  it('growth is capped and damped', () => {
    const d = history(21, i => ({ received: 100 + i * 20 }))
    const m = flowModel(d.months.filter(m => !m.partial).slice(1), FLOWS.in)
    expect(m.growth).toBe(MAX_GROWTH)
    // Damped: the trend adds less each month.
    const p = (h: number) => project({ ...m, season: new Map() }, '2027-01', h, 20)
    expect(p(2) - p(1)).toBeLessThan(p(1) - p(0))
    expect(DAMPING).toBeLessThan(1)
  })
  it('rolls the backlog forward: steady net inflow grows it by about that much a month', () => {
    const f = forecast(history(21, () => ({})), workingDays)!
    expect(f.months).toEqual(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'])
    expect(f.gap).toBeGreaterThan(8)
    expect(f.gap).toBeLessThan(13)
    const asNow = f.scenarios[0].values
    expect(asNow[5]).toBeGreaterThan(asNow[0])
    expect(f.actual.at(-1)).toMatchObject({ value: 200, today: true })
  })
  it('scenarios: L2 back to its previous pace, and the subcontractor escalating most brought to average', () => {
    const d = history(21, i => (i >= 15 ? { resolved: 175, resolvedL2: 5 } : { resolvedL2: 15 }))
    const f = forecast(d, workingDays)!
    expect(f.scenarios.map(s => s.key)).toEqual(['asNow', 'l2', 'both'])
    expect(f.l2Extra!).toBeGreaterThan(0)
    expect(f.escalation).toMatchObject({ name: 'UNIT-T' })
    const end = (k: string) => f.scenarios.find(s => s.key === k)!.values[5]
    expect(end('both')).toBeLessThan(end('l2'))
    expect(end('l2')).toBeLessThan(end('asNow'))
    expect(f.range!.low).toBeLessThan(end('asNow'))
  })
})

// ─── comparison and sentences ────────────────────────────────────────────────

describe('model', () => {
  const d = history(21, (i, ym) => ym >= '2026-07' ? { received: 192, resolved: 175, escalated: 26, resolvedL2: 6, avoidable: 8 } : ym >= '2026-01' ? { received: 197, resolved: 196, escalated: 21, resolvedL2: 12 } : {})
  const period = { from: '2026-01-01', to: '2026-12-15' }
  it('splits complete months in two and leaves the current one out', () => {
    const h = halves(d, period)!
    expect([h.aLabel, h.bLabel, h.leftOut]).toEqual(['Jan–Jun', 'Jul–Nov', 'December'])
  })
  it('compares six figures with a verdict each', () => {
    const ms = compare(d, halves(d, period)!)
    const by = (k: string) => ms.find(m => m.key === k)!
    expect(by('received')).toMatchObject({ a: 197, b: 192, verdict: 'flat', note: 'Demand did not grow' })
    expect(by('escalations')).toMatchObject({ verdict: 'worse', note: 'Up by about a quarter' })
    expect(by('closedL2')).toMatchObject({ a: 12, b: 6, verdict: 'worse', note: 'Half the first-half pace' })
    expect(by('avoidable').verdict).toBe('better')
    expect(by('backlog')).toMatchObject({ aLabel: 'End of June', bLabel: 'Today', verdict: 'worse' })
    expect(by('promise').verdict).toBe('flat')
    expect(tally(ms)).toEqual({ worse: 3, flat: 2, better: 1 })
  })
  it('the headline', () => {
    expect(headline(d, halves(d, period), 'year', period)).toBe('Demand held steady in 2026. The backlog still grew, because tickets now leave the queue more slowly.')
  })
  it('change words', () => {
    expect(changeWords(0.27)).toBe('about a quarter')
    expect(changeWords(-0.5)).toBe('about half')
    expect(changeWords(0.12)).toBe('about 12%')
  })
  it('the flow takeaway', () => {
    expect(flowTakeaway({ received: 2253, solvedL1: 1974, sentL2: 260, solvedL2: 105, waitingL2: 155, openL1: 19 }))
      .toBe('L1 closes almost everything it keeps. What gets stuck is the small stream sent to L2: more than half of it is still waiting.')
  })
  it('forecast wording', () => {
    const f = forecast(history(21, i => (i >= 15 ? { resolved: 175, resolvedL2: 5 } : { resolvedL2: 15 })), workingDays)!
    expect(forecastTakeaway(f)).toMatch(/^Where the open backlog goes by June 2027 under each decision\. /)
    expect(holdFlat(f).value).toMatch(/^\+\d+$/)
    expect(scenarioCards(f).map(c => c.key)).toEqual(['asNow', 'l2', 'both'])
  })
})

// ─── Partner action items ──────────────────────────────────────────────────────

describe('partyDecisions', () => {
  it('builds per-partner months from the rows, spellings merged, unknowns skipped', () => {
    const d = buildGeneralData([
      row('2026-01-05', 'ESCALATED_TO_L2', null, { subcontractor: 'Unit-T' }),
      row('2026-01-06', 'DONE', '2026-01-07', { designPartner: 'Unknown' }),
      row('2026-01-08', 'DONE', '2026-01-09'),
    ], { from: '2026-01-01', to: '2026-01-31' }, '2026-01-31')
    const unit = d.parties.find(p => p.kind === 'subcontractor')!
    expect(unit).toMatchObject({ name: 'UNIT-T', variants: ['UNIT-T', 'Unit-T'], openNow: 1, waitingL2: 1 })
    expect(unit.months[0]).toMatchObject({ month: '2026-01', received: 3, escalated: 1, timed: 2, withinPromise: 2 })
    expect(d.parties.filter(p => p.kind === 'partner').map(p => p.name)).toEqual(['BYON'])
  })

  // Team: 197 then 192 a month, ~10% then ~13.5% escalated (history() below sets 26 escalations a month in Jul–Nov).
  const base = history(21, (_, ym) => ym >= '2026-07' ? { received: 192, escalated: 26, timed: 180, withinPromise: 170 } : ym >= '2026-01' ? { received: 197, escalated: 20 } : {}, 232)
  const months = (fn: (ym: string) => Omit<Party['months'][number], 'month'> | null) =>
    base.months.map(m => (fn(m.month) ? { month: m.month, ...fn(m.month)! } : null)).filter(Boolean) as Party['months']
  const party = (name: string, kind: Party['kind'], fn: Parameters<typeof months>[0], openNow = 5, waitingL2 = 0): Party =>
    ({ kind, name, variants: [name], months: months(fn), openNow, waitingL2 })
  const period = { from: '2026-01-01', to: '2026-12-15' }

  const data: GeneralData = {
    ...base,
    parties: [
      // Escalates a lot in the second half.
      party('UNIT-T', 'subcontractor', ym => ym >= '2026-07' ? { received: 20, escalated: 8, timed: 18, withinPromise: 16 } : ym >= '2026-01' ? { received: 20, escalated: 4, timed: 18, withinPromise: 17 } : null, 60, 44),
      // Same name as a design partner: listed once.
      party('UNIT-T', 'partner', ym => ym >= '2026-07' ? { received: 15, escalated: 5, timed: 14, withinPromise: 12 } : null),
      // Slow: within promise far under the team's.
      party('BESIX', 'subcontractor', ym => ym >= '2026-07' ? { received: 30, escalated: 3, timed: 30, withinPromise: 18 } : null),
      // Fine.
      party('CIRCET', 'subcontractor', ym => ym >= '2026-07' ? { received: 40, escalated: 4, timed: 38, withinPromise: 37 } : null),
      // Too small to judge.
      party('PTM', 'subcontractor', ym => ym === '2026-08' ? { received: 5, escalated: 5, timed: 0, withinPromise: 0 } : null),
    ],
  }

  it('ranks by excess tickets, one row per name, small partners left out', () => {
    const ds = partyDecisions(data, halves(data, period)!)
    expect(ds.map(d => `${d.party.name}:${d.signal}`)).toEqual(['UNIT-T:escalation', 'BESIX:promise'])
  })
  it('escalation evidence and link', () => {
    const d = partyDecisions(data, halves(data, period)!).find(x => x.signal === 'escalation')!
    expect(d.title).toBe('Review escalations with UNIT-T')
    expect(d.facts[0]).toMatch(/^Escalation rate 20% → 40% \(all partners 13\.5%\)$/)
    // 60 open, 44 of them at L2: the backlog joins the escalation decision.
    expect(d.facts[1]).toBe('60 open now, 26% of the backlog, 44 waiting at L2')
    expect(d.alarm).toBe(true)
    expect(decodeURIComponent(d.action.href)).toBe('/tickets?subcontractor=UNIT-T&status=ESCALATED_TO_L2,DONE_BY_L2&startDate=2026-07-01,2026-11-30')
  })
  it('promise evidence', () => {
    const d = partyDecisions(data, halves(data, period)!).find(x => x.signal === 'promise')!
    expect(d.facts).toEqual(['60% within promise (all partners 94%)', '60 of 150 resolved late'])
  })
  it('a queue mostly at L2 without high escalations: chase L2; mostly at L1: clear them', () => {
    const l2 = party('ZTE', 'subcontractor', ym => ym >= '2026-07' ? { received: 20, escalated: 2, timed: 18, withinPromise: 17 } : null, 40, 40)
    const l1 = party('APK', 'subcontractor', ym => ym >= '2026-07' ? { received: 20, escalated: 2, timed: 18, withinPromise: 17 } : null, 40, 5)
    const ds = partyDecisions({ ...data, parties: [l2, l1] }, halves(data, period)!)
    expect(ds.map(d => d.title)).toEqual(["Chase L2 on ZTE's escalations", "Clear APK's open tickets"])
    expect(decodeURIComponent(ds[1].action.href)).toBe('/tickets?subcontractor=APK&status=NOT_YET_STARTED,IN_PROGRESS,ON_HOLD,REOPENED')
  })
  it('nothing when no partner stands out', () => {
    expect(partyDecisions({ ...data, parties: [data.parties[3]] }, halves(data, period)!)).toEqual([])
  })
})
