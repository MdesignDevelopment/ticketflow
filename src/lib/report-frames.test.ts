import { describe, expect, it } from 'vitest'
import { defaultReportTitle, formatRangeText, formatShortRange, reportWeekNumber, resolveReportFrame } from '@/lib/report-frames'

const at = (ymd: string) => new Date(`${ymd}T12:00:00Z`)
const r = (preset: Parameters<typeof resolveReportFrame>[0], day: string, custom?: { from: string; to: string }) =>
  resolveReportFrame(preset, at(day), custom)

describe('thisWeek', () => {
  it('Monday to today, previous week up to the same weekday', () => {
    const f = r('thisWeek', '2026-12-09') // Wednesday
    expect(f.current).toEqual({ from: '2026-12-07', to: '2026-12-09' })
    expect(f.previous).toEqual({ from: '2026-11-30', to: '2026-12-02' })
  })
  it('uses whole weeks on a weekend', () => {
    const f = r('thisWeek', '2026-12-13') // Sunday
    expect(f.current).toEqual({ from: '2026-12-07', to: '2026-12-11' })
    expect(f.previous).toEqual({ from: '2026-11-30', to: '2026-12-04' })
    expect(f.currentText).toBe('Mon 7 – Fri 11 Dec 2026')
    expect(f.previousText).toBe('vs Mon 30 Nov – Fri 4 Dec 2026')
  })
})

describe('lastWeek', () => {
  it('is the last completed Mon-Fri', () => {
    const f = r('lastWeek', '2026-12-15')
    expect(f.current).toEqual({ from: '2026-12-07', to: '2026-12-11' })
    expect(f.previous).toEqual({ from: '2026-11-30', to: '2026-12-04' })
  })
})

describe('months', () => {
  it('thisMonth clamps the previous month end', () => {
    const f = r('thisMonth', '2027-03-31')
    expect(f.current).toEqual({ from: '2027-03-01', to: '2027-03-31' })
    expect(f.previous).toEqual({ from: '2027-02-01', to: '2027-02-28' })
    expect(r('thisMonth', '2028-03-31').previous).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
  it('lastMonth', () => {
    const f = r('lastMonth', '2026-01-10')
    expect(f.current).toEqual({ from: '2025-12-01', to: '2025-12-31' })
    expect(f.previous).toEqual({ from: '2025-11-01', to: '2025-11-30' })
  })
})

describe('lastQuarter', () => {
  it('15 Dec 2026 -> Jul-Sep, previous Apr-Jun', () => {
    const f = r('lastQuarter', '2026-12-15')
    expect(f.current).toEqual({ from: '2026-07-01', to: '2026-09-30' })
    expect(f.previous).toEqual({ from: '2026-04-01', to: '2026-06-30' })
  })
  it('crosses the year boundary', () => {
    const f = r('lastQuarter', '2026-02-02')
    expect(f.current).toEqual({ from: '2025-10-01', to: '2025-12-31' })
    expect(f.previous).toEqual({ from: '2025-07-01', to: '2025-09-30' })
  })
  it('on the first day of a quarter', () => {
    expect(r('lastQuarter', '2026-10-01').current).toEqual({ from: '2026-07-01', to: '2026-09-30' })
  })
})

describe('custom', () => {
  it('previous has the same number of business days', () => {
    const f = r('custom', '2026-12-15', { from: '2026-12-07', to: '2026-12-11' })
    expect(f.previous).toEqual({ from: '2026-11-30', to: '2026-12-04' })
  })
  it('skips weekends and holidays (25 Dec)', () => {
    // 4-8 Jan 2027 = 5 business days; previous ends 31 Dec (1 Jan is a holiday) and goes back over 25 Dec: 31, 30, 29, 28, 24.
    const f = resolveReportFrame('custom', at('2027-01-10'), { from: '2027-01-04', to: '2027-01-08' })
    expect(f.previous).toEqual({ from: '2026-12-24', to: '2026-12-31' })
    const g = resolveReportFrame('custom', at('2027-01-10'), { from: '2026-12-28', to: '2026-12-28' })
    expect(g.previous).toEqual({ from: '2026-12-24', to: '2026-12-24' })
  })
  it('swaps reversed dates and caps the end at today', () => {
    const f = r('custom', '2026-12-15', { from: '2026-12-20', to: '2026-12-07' })
    expect(f.current).toEqual({ from: '2026-12-07', to: '2026-12-15' })
  })
  it('rejects missing or future periods', () => {
    expect(() => r('custom', '2026-12-15')).toThrow()
    expect(() => r('custom', '2026-12-15', { from: '2027-01-05', to: '2027-01-09' })).toThrow()
  })
})

describe('text and titles', () => {
  it('formats ranges', () => {
    expect(formatRangeText('2026-12-07', '2026-12-07')).toBe('Mon 7 Dec 2026')
    expect(formatRangeText('2026-12-28', '2027-01-01')).toBe('Mon 28 Dec 2026 – Fri 1 Jan 2027')
  })
  it('default titles', () => {
    expect(defaultReportTitle('lastWeek', r('lastWeek', '2026-12-15').current)).toBe('Weekly report — W50 2026')
    expect(defaultReportTitle('lastMonth', r('lastMonth', '2026-12-15').current)).toBe('Monthly report — November 2026')
    expect(defaultReportTitle('lastQuarter', r('lastQuarter', '2026-12-15').current)).toBe('Quarterly report — Q3 2026')
    expect(defaultReportTitle('custom', { from: '2026-12-07', to: '2026-12-11' })).toBe('Report — 7–11 Dec 2026')
  })
})

describe('formatShortRange', () => {
  it('drops repeated month and year', () => {
    expect(formatShortRange('2026-12-07', '2026-12-11')).toBe('7–11 Dec 2026')
    expect(formatShortRange('2026-11-30', '2026-12-04')).toBe('30 Nov – 4 Dec 2026')
    expect(formatShortRange('2026-11-30', '2026-12-04', false)).toBe('30 Nov – 4 Dec')
    expect(formatShortRange('2026-12-28', '2027-01-01')).toBe('28 Dec 2026 – 1 Jan 2027')
    expect(formatShortRange('2026-12-07', '2026-12-07')).toBe('7 Dec 2026')
  })
})

describe('reportWeekNumber', () => {
  it('numbers a range inside one week that starts on its Monday', () => {
    expect(reportWeekNumber('2026-12-07', '2026-12-11')).toBe(50)
    expect(reportWeekNumber('2026-12-07', '2026-12-08')).toBe(50)
  })
  it('is null for other ranges', () => {
    expect(reportWeekNumber('2026-12-08', '2026-12-11')).toBeNull()
    expect(reportWeekNumber('2026-12-01', '2026-12-31')).toBeNull()
  })
})
