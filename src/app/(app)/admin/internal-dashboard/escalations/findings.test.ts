import { describe, it, expect } from 'vitest'
import type { EscData, EscMonth, EscSubco } from '../types'
import type { L2Data, L2WeekPoint } from '../l2/types'
import {
  ageingFinding, capacityFinding, dataQualityFinding, decisionFindings, durationTakeaway, flowTakeaway, gapRun, idsHref,
  isHighRate, monthlySubtitle, queueAxis, queueSubtitle, sourcesTakeaway, subcoHref, subcontractorFinding,
} from './findings'

const PERIOD = { from: '2026-01-01', to: '2026-12-17' }

const MONTHLY: EscMonth[] = [
  [15, 10], [13, 10], [18, 14], [29, 19], [23, 10], [24, 11], [34, 19], [16, 4], [25, 4], [28, 2], [35, 2], [0, 0],
].map(([escalated, resolved], i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, escalated, resolved, partial: i === 11 }))

const sub = (name: string, escalated: number, total: number, variants = [name]): EscSubco =>
  ({ name, variants, escalated, total, pct: Math.round((escalated / total) * 100) })

function esc(over: Partial<EscData> = {}): EscData {
  return {
    kpis: { totalEscalated: 260, stillOpen: 150, resolvedByL2: 105, avgDaysToClose: 66, escalationRate: 11.5, totalInPeriod: 2253 },
    monthly: MONTHLY,
    bySubcontractor: [sub('UNIT-T', 56, 208), sub('CIRCET', 43, 409), sub('BESIX', 33, 260), sub('ZTE', 31, 183), sub('TINY', 3, 4)],
    duplicateSubcontractors: [],
    resolutionBuckets: [
      { sort: 1, range: '1 day or less', count: 14 }, { sort: 2, range: '1–3 days', count: 6 }, { sort: 3, range: '3–7 days', count: 8 },
      { sort: 4, range: '7–14 days', count: 6 }, { sort: 5, range: 'Over 14 days', count: 59 },
    ],
    ...over,
  }
}

const ids = (n: number, prefix = 't') => Array.from({ length: n }, (_, i) => `${prefix}${i}`)
const ic = (count: number) => ({ count, ticketIds: ids(count) })

function week(monday: string, open: number | null, escalated = 0, returned = 0, partial = false): L2WeekPoint {
  return {
    id: monday, monday, friday: monday, partial, available: open != null,
    open: open == null ? null : ic(open), escalated: open == null ? null : ic(escalated), returned: open == null ? null : ic(returned),
  }
}

function l2(over: Partial<L2Data> = {}): L2Data {
  const oldest = Array.from({ length: 20 }, (_, i) => ({
    id: `o${i}`, ticketNumber: `#100${i}`, partner: 'ESC', reason: 'Not set', topic: null, ageDays: 140 - i, sinceKnown: false, since: null, jiraUrl: null,
  }))
  return {
    generatedAt: '2026-12-17T10:00:00Z',
    historyStart: '2026-06-15T08:00:00Z',
    period: { ...PERIOD, prevFrom: '2025-01-15', prevTo: '2025-12-31' },
    edges: { short: 5, long: 20 },
    headline: {
      open: { current: ic(218), previous: ic(218) }, escalated: { current: ic(0), previous: ic(3) }, returned: { current: ic(0), previous: ic(0) },
      avgReturned: { current: { average: 22.2, counted: 30, excluded: 46, ticketIds: [] }, previous: { average: null, counted: 0, excluded: 0, ticketIds: [] } },
    },
    weeks: [week('2026-09-28', 179, 2), week('2026-10-05', 180, 4, 1), week('2026-11-09', 170, 1, 21), week('2026-12-07', 218, 3), week('2026-12-14', 218, 0, 0, true)],
    age: {
      buckets: [{ key: 'short', label: 'Under 1 week', ...ic(0) }, { key: 'mid', label: '1–4 weeks', ...ic(24) }, { key: 'long', label: 'Over a month', ...ic(194) }],
      oldest,
      unknownSince: 104,
    },
    byReason: [{ label: 'Not set', ...ic(218) }],
    byTopic: [{ label: 'Export / Schemes', ...ic(65) }, { label: 'Other topics', ...ic(53) }, { label: 'No topic', ...ic(18) }],
    avgOpen: { average: 54, counted: 114, excluded: 104, ticketIds: [] },
    ...over,
  }
}

describe('gapRun', () => {
  it('finds the finished months at the end where L2 resolved at most half', () => {
    expect(gapRun(MONTHLY)).toEqual({ from: 7, to: 10, escalated: 104, resolved: 12 })
  })
  it('needs two months', () => {
    const m = MONTHLY.map((x, i) => (i === 9 ? { ...x, resolved: 20 } : x))
    expect(gapRun(m)).toBeNull()
  })
  it('is null when L2 keeps up', () => {
    expect(gapRun(MONTHLY.map(x => ({ ...x, resolved: x.escalated })))).toBeNull()
  })
})

describe('monthly sentences', () => {
  it('names the month the gap opened', () => {
    expect(monthlySubtitle(MONTHLY)).toBe('The gap opened in August.')
    expect(flowTakeaway(MONTHLY)).toBe('Escalations keep rising while L2 resolutions fell to a handful a month after July.')
  })
})

describe('queue', () => {
  it('says when the queue fell only once', () => {
    expect(queueSubtitle(l2().weeks)).toBe('It only fell once: 21 tickets returned from L2 in the week of 9 Nov.')
  })
  it('counts several falls', () => {
    const w = [week('2026-11-02', 10), week('2026-11-09', 8), week('2026-11-16', 9), week('2026-11-23', 7)]
    expect(queueSubtitle(w)).toBe('Down from 10 to 7; it fell in 2 of 3 weeks.')
  })
  it('skips weeks before the history', () => {
    expect(queueSubtitle([week('2026-06-01', null), week('2026-06-08', 4)])).toBe('Not enough history yet to show a trend.')
  })
  it('puts the axis under the data', () => {
    expect(queueAxis([179, 218])).toEqual({ min: 140, max: 220, step: 20 })
    expect(queueAxis([0, 3])).toEqual({ min: 0, max: 5, step: 5 })
  })
})

describe('findings', () => {
  it('capacity: L2 almost stopped closing', () => {
    const f = capacityFinding(esc(), l2())
    expect(f).toMatchObject({ alarm: true, title: 'L2 has almost stopped closing tickets' })
    expect(f?.text).toBe('From August to November 104 tickets went to L2 and 12 were resolved. The open queue rose from 179 to 218 since 28 Sep.')
  })

  it('subcontractor: highest rate among those with enough tickets', () => {
    const f = subcontractorFinding(esc(), PERIOD)
    expect(f?.title).toBe('UNIT-T escalates 27% of its tickets')
    expect(f?.text).toBe('56 escalations, 34% of all of them, at more than twice the 11.5% average. ZTE follows at 17%.')
    expect(f?.action?.href).toBe(subcoHref(sub('UNIT-T', 56, 208), PERIOD))
  })

  it('flags at twice the average, on 20 tickets or more', () => {
    expect(isHighRate(sub('UNIT-T', 56, 208), 11.5)).toBe(true)
    expect(isHighRate(sub('ZTE', 31, 183), 11.5)).toBe(false)
    expect(isHighRate(sub('TINY', 3, 4), 11.5)).toBe(false)
  })

  it('ageing: old share, the 20 oldest and their Jira links', () => {
    const f = ageingFinding(l2())
    expect(f?.title).toBe('194 escalations are older than a month')
    expect(f?.text).toBe('That is 89% of the open queue. The 20 oldest have waited at least 121 business days, and none has a Jira link.')
    expect(f?.action?.label).toBe('Triage the 20 oldest')
  })

  it('data quality: reasons, dates and duplicate names', () => {
    const f = dataQualityFinding(esc({ duplicateSubcontractors: [{ name: 'CYIENT', spellings: 2 }] }), l2())
    expect(f?.title).toBe('No open escalation has a reason')
    expect(f?.text).toBe('All 218 show "Not set", 104 have no escalation date and CYIENT is listed twice. Nobody can yet say why tickets go to L2.')
    expect(f?.action?.label).toBe('Add the missing reasons')
  })

  it('data quality: nothing to report', () => {
    const clean = l2({ byReason: [{ label: 'Not set', ...ic(0) }], age: { ...l2().age, unknownSince: 0 } })
    expect(dataQualityFinding(esc(), clean)).toBeNull()
  })

  it('without the L2 data only the escalation-based findings remain', () => {
    expect(decisionFindings(esc(), null, PERIOD).map(f => f.key)).toEqual(['capacity', 'subcontractor'])
  })
})

describe('section takeaways', () => {
  it('sources: subcontractors with 10%+ share and the top topic', () => {
    expect(sourcesTakeaway(esc(), l2())).toBe('Four subcontractors send 98% of escalations. Export / Schemes holds 30% of the open queue.')
  })
  it('durations', () => {
    expect(durationTakeaway(esc(), l2())).toBe('Most of the queue is old, and most closures take more than 14 days.')
    expect(durationTakeaway(esc(), null)).toBe('Most closures take more than 14 days.')
  })
})

describe('idsHref', () => {
  it('falls back to the open queue above 300 ids', () => {
    expect(idsHref(['a', 'b'])).toBe('/tickets?ids=a,b')
    expect(idsHref(ids(301))).toBe('/tickets?status=ESCALATED_TO_L2')
  })
})
