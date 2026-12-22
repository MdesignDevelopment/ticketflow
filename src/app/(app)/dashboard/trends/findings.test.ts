import { describe, expect, it } from 'vitest'
import {
  backlogTrend, capacityFinding, compactRange, monthAxisLabels, partnerFinding, periodLine, roughWhen, twoPhaseSplit, worstPartner,
} from './findings'
import type { PartnerRow, TrendsData } from './types'

const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(m => `2026-${m}`)
const point = (month: string, i: number, n = 12) => ({ month, label: month, partial: i === n - 1 })

function partner(name: string, received: number, within: number | null): PartnerRow {
  return { partner: name, received: { current: received, previous: null }, sharePct: 0, avoidable: 0, avoidablePct: null, withinPromisePct: within }
}

// The approved design's figures: 93.5% overall, UNIT-T at 65.2% on 88 tickets, CIRCET next at 92.7%.
const PARTNERS: PartnerRow[] = [
  partner('WKF', 301, 96.8),
  partner('CIRCET', 289, 92.7),
  partner('CAS-VOS', 184, 95.4),
  partner('UNIT-T', 88, 65.2),
  partner('Other partners', 510, 50), // never the worst: not a named partner
]

const RECEIVED = [197, 165, 194, 205, 197, 223, 213, 162, 200, 206, 180, 111]
const RESOLVED = [162, 140, 194, 195, 182, 216, 199, 150, 200, 179, 167, 95]
const OPEN = [95, 120, 120, 130, 145, 152, 166, 178, 178, 205, 218, 234]

function demand(open = OPEN, received = RECEIVED, resolved = RESOLVED, openNow = open[open.length - 1]): TrendsData['demand'] {
  return {
    received: { current: 0, previous: null },
    resolved: { current: 0, previous: null },
    perMonth: { current: 0, previous: null },
    openNow,
    monthly: open.map((o, i) => ({ ...point(MONTHS[i], i, open.length), received: received[i], resolved: resolved[i], openAtEnd: o })),
  }
}

describe('worstPartner', () => {
  it('finds the named partner furthest under the average, with the gap and the next-worst rate', () => {
    const w = worstPartner(PARTNERS, 93.5)
    expect(w).toEqual({
      partner: 'UNIT-T', tickets: 88, withinPromisePct: 65.2, overallPct: 93.5, gap: 28.3, nextWorstPct: 92.7, farBelow: true,
    })
  })

  it('is not flagged within 10 points of the average', () => {
    const w = worstPartner([partner('A', 10, 90), partner('B', 10, 95)], 93.5)
    expect(w?.partner).toBe('A')
    expect(w?.farBelow).toBe(false)
  })

  it('skips partners without resolved tickets, and returns null without data', () => {
    expect(worstPartner([partner('A', 10, null), partner('B', 5, 80)], 90)?.partner).toBe('B')
    expect(worstPartner([partner('A', 10, null)], 90)).toBeNull()
    expect(worstPartner(PARTNERS, null)).toBeNull()
  })

  it('writes the partner card in the design sentence shapes', () => {
    const f = partnerFinding(PARTNERS, 93.5)!
    expect(f.title).toBe('UNIT-T is 28 points under the promise')
    expect(f.text).toBe('65.2% within promise on 88 tickets, against 93.5% overall. Every other named partner is at 92.7% or better.')
    expect(f.alarm).toBe(true)
    expect(f.action).toEqual({ label: 'Review UNIT-T tickets', href: '/dashboard/partners/UNIT-T' })
  })
})

describe('backlogTrend', () => {
  it('measures the backlog from the first month to now and lists the months intake did not beat resolution', () => {
    const b = backlogTrend(demand())!
    expect(b.from).toBe(95)
    expect(b.to).toBe(234)
    expect(b.exceptions).toEqual(['2026-03', '2026-09'])
    expect(b.growthMonths).toHaveLength(10)
  })

  it('projects the next round hundred at the current pace', () => {
    // +139 over 11 month steps ≈ 12.6 a month: 300 is 66 away, 6 months after Dec 2026 → Jun 2027.
    expect(backlogTrend(demand())!.projection).toEqual({ passes: 300, when: 'mid-2027' })
  })

  it('does not project a shrinking backlog', () => {
    const b = backlogTrend(demand([200, 180, 150], [10, 10, 10], [30, 40, 40], 150))!
    expect(b.projection).toBeNull()
  })

  it('writes the capacity card in the design sentence shapes', () => {
    const f = capacityFinding(demand())!
    expect(f.title).toBe('The backlog grew from 95 to 234')
    expect(f.text).toBe('Intake beat resolution in every month except March and September. At this pace the backlog passes 300 by mid-2027.')
  })

  it('says when the backlog fell', () => {
    const f = capacityFinding(demand([200, 180, 150], [10, 10, 10], [30, 40, 40], 150))!
    expect(f.title).toBe('The backlog fell from 200 to 150')
  })

  it('returns null without months', () => {
    expect(backlogTrend(demand([], [], [], 0))).toBeNull()
  })
})

describe('roughWhen', () => {
  it('names the third of the year', () => {
    expect(roughWhen('2027-02')).toBe('early 2027')
    expect(roughWhen('2027-06')).toBe('mid-2027')
    expect(roughWhen('2027-11')).toBe('late 2027')
  })
})

describe('twoPhaseSplit', () => {
  const avoid = [22, 19.5, 15, 20, 3.5, 8.5, 6, 4.9, 2.5, 3.7, 2.8, 1.8]
  const months = avoid.map((v, i) => ({ ...point(MONTHS[i], i), avoidablePct: v as number | null }))

  it('finds the change point and each phase average', () => {
    const s = twoPhaseSplit(months)!
    expect(s.at).toBe(4)
    expect(Math.round(s.before)).toBe(19)
    expect(Math.round(s.after)).toBe(4)
    expect([s.beforeLabel, s.afterLabel, s.changeMonth]).toEqual(['Jan–Apr', 'May–Dec', '2026-05'])
  })

  it('returns null for a steady series or too few months', () => {
    expect(twoPhaseSplit(months.map(m => ({ ...m, avoidablePct: 10 })))).toBeNull()
    expect(twoPhaseSplit(months.slice(0, 3))).toBeNull()
  })
})

describe('page head', () => {
  it('writes compact ranges', () => {
    expect(compactRange('2026-01-01', '2026-12-17')).toBe('1 Jan – 17 Dec 2026')
    expect(compactRange('2025-12-01', '2026-02-17')).toBe('1 Dec 2025 – 17 Feb 2026')
  })

  it('says whether there is a period to compare with', () => {
    const period = { period: 'last12m', label: '', current: { from: '2026-01-01', to: '2026-12-17' }, previous: { from: '2025-01-01', to: '2025-12-17' }, currentText: '', previousText: '' } as const
    expect(periodLine({ period, hasComparison: false, firstMonth: '2025-04' })).toBe('1 Jan – 17 Dec 2026. No complete earlier period to compare yet.')
    expect(periodLine({ period, hasComparison: true, firstMonth: '2025-04' })).toBe('1 Jan – 17 Dec 2026. Compared with 1 Jan – 17 Dec 2025.')
  })

  it('labels months, with the year when the series crosses one', () => {
    expect(monthAxisLabels([point('2026-11', 0, 2), point('2026-12', 1, 2)])).toEqual(['Nov', 'Dec*'])
    expect(monthAxisLabels([point('2026-12', 0, 2), point('2027-01', 1, 2)])).toEqual(['Dec 26', 'Jan 27*'])
  })
})
