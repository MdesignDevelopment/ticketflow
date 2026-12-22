import { describe, it, expect } from 'vitest'
import type { PerfCategory, PerfData, PerfWeek } from '../types'
import {
  capacityFinding, closingShares, dataQualityFinding, decisionFindings, headLine, outsizedShare, quietRun, recentWeeks,
  resolutionFinding, rollingAverage, shareWords, slowRatio, timeTakeaway, weeklyTakeaway,
} from './findings'

const PERIOD = { from: '2026-01-01', to: '2026-12-17' }

const monday = (i: number) => new Date(Date.UTC(2025, 11, 29) + i * 7 * 86_400_000).toISOString().slice(0, 10)
/** 51 weeks of 2026; week 1 and the last are partial. Categories 2 and 3: 4 a week until week 24, then nearly none. */
function weeks(totals: number[], cat23: (i: number) => number = i => (i < 24 ? 4 : i === 40 || i === 45 ? 1 : 0)): PerfWeek[] {
  return totals.map((total, i) => {
    const c = cat23(i)
    return {
      year: 2026, week: i + 1, label: `W${i + 1}`, monday: monday(i),
      cat1: total - c, cat2: Math.floor(c / 2), cat3: c - Math.floor(c / 2), other: 0, total,
      partial: i === 0 || i === totals.length - 1,
    }
  })
}
const cat = (category: string | null, label: string, tickets: number, closed: number, avgDays: number, median: number | null, within: number | null): PerfCategory =>
  ({ category, label, tickets, closed, avgDays, medianBusinessDays: median, withinPromisePct: within })

const TOTALS = Array.from({ length: 51 }, (_, i) => (i === 0 ? 5 : i === 50 ? 6 : i === 26 ? 25 : i === 25 ? 64 : i >= 46 ? 56 : 44))
const DATA: PerfData = {
  kpis: {
    totalTickets: 2253, avgTicketsPerWeek: 45.1, avgDaysToClose: 4.3,
    cat1Count: 2151, cat2Count: 39, cat3Count: 63, cat1AvgDays: 2.4, cat2AvgDays: 6.8, cat3AvgDays: 101.3,
  },
  byWeek: [],
  weeks: weeks(TOTALS),
  byCategory: [
    cat('CATEGORY_1', 'Category 1', 2151, 2100, 2.4, 0, 95.1),
    cat('CATEGORY_2', 'Category 2', 39, 38, 6.8, 1, 86.1),
    cat('CATEGORY_3', 'Category 3', 63, 50, 101.3, 53, 27.7),
  ],
  promiseDays: 3,
}

describe('figures', () => {
  it('head line with the week range', () => {
    expect(headLine(DATA, 'year', PERIOD)).toBe('1 Jan – 17 Dec 2026, weeks 1 to 51. Days to close are calendar days, closed tickets only.')
    expect(headLine(null, 'all', { from: '2004-01-01', to: '2026-12-17' })).toMatch(/^All time, 1 Jan 2004 – 17 Dec 2026\. Days/)
  })
  it('the last 4 complete weeks, the partial one left out', () => {
    const r = recentWeeks(DATA.weeks)!
    expect([r.first.week, r.last.week]).toEqual([47, 50])
    expect(r.avg).toBe(56)
  })
  it('rolling average starts at the 4th complete week and skips partial windows', () => {
    const r = rollingAverage(DATA.weeks)
    expect(r.slice(0, 4)).toEqual([null, null, null, null])
    expect(r[4]).toBe(44)
    expect(r[50]).toBeNull()
  })
  it('slowest category ratio and closing-time shares', () => {
    expect(slowRatio(DATA)).toBe(42)
    const shares = closingShares(DATA)
    expect(Math.round(shares[2].ticketsPct)).toBe(3)
    expect(Math.round(shares[2].daysPct)).toBe(49)
    expect(outsizedShare(DATA)?.key).toBe('CATEGORY_3')
  })
  it('share words', () => {
    expect(shareWords(49)).toBe('half')
    expect(shareWords(33)).toBe('a third')
    expect(shareWords(58)).toBe('58%')
  })
  it('the quiet run of Category 2 and 3', () => {
    expect(quietRun(DATA.weeks)).toEqual({ start: 24, weeks: 27, count: 2, before: 96 })
    expect(quietRun(weeks(TOTALS, () => 3))).toBeNull()
  })
  it('sentences', () => {
    expect(weeklyTakeaway(DATA)).toBe('Busiest week: 64 tickets in week 26; quietest: 25 in week 27. The last 4 weeks run 11 a week above the average.')
    expect(timeTakeaway(DATA)).toBe('Category 1 closes in 2.4 days. Category 3 is a different kind of work and needs its own target.')
  })
})

describe('findings', () => {
  it('resolution time', () => {
    const f = resolutionFinding(DATA)!
    expect(f.title).toBe('3% of tickets take half of all closing time')
    expect(f.text).toBe('Category 3 tickets average 101.3 days. Give them an owner and a target, or they will keep the overall average high.')
    expect(f.alarm).toBe(true)
  })
  it('no resolution finding when categories close alike', () => {
    const even = { ...DATA, byCategory: DATA.byCategory.map(c => ({ ...c, avgDays: 3 })) }
    expect(resolutionFinding(even)).toBeNull()
  })
  it('data quality', () => {
    const f = dataQualityFinding(DATA, PERIOD)!
    expect(f.title).toBe('Categories 2 and 3 vanished after week 24')
    expect(f.text).toBe('About 100 such tickets until 14 Jun, 2 since. Either the work changed or the tagging stopped. Until that is clear, the category figures here cover the first half only.')
    expect(f.action?.href).toBe('/tickets?startDate=2026-06-15%2C2026-12-17')
  })
  it('capacity', () => {
    const f = capacityFinding(DATA, 'year')!
    expect(f.title).toBe('Weekly volume swings from 25 to 64')
    expect(f.text).toBe('The last 4 weeks averaged 56, well above the 45 a week of the year. Staff for weeks near 55, not for the average.')
  })
  it('all three, in order', () => {
    expect(decisionFindings(DATA, 'year', PERIOD).map(f => f.key)).toEqual(['resolution', 'dataQuality', 'capacity'])
  })
})
