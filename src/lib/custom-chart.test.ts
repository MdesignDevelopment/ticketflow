import { describe, it, expect } from 'vitest'
import { weekById } from './be-calendar'
import {
  DEFAULT_CHART, OTHER_KEY, allowedTypes, chartSummary, computeChart, defaultChartTitle, fitChartConfig, isChartEmpty,
  maxCategories, sanitizeChartConfig, type ChartConfig, type ChartTicket,
} from './custom-chart'
import { sanitizeBlocks } from './report-blocks'
import type { StatusChange } from './status-history'

const d = (s: string) => new Date(s)
const ch = (createdAt: string, oldValue: string | null, newValue: string | null): StatusChange => ({ createdAt: d(createdAt), oldValue, newValue })

// 2026-12-07 is a Monday (W50); Brussels is UTC+1 in December.
const HIST = d('2026-01-01T00:00:00Z')
const NOW = d('2026-12-20T12:00:00Z')
const W50 = { from: '2026-12-07', to: '2026-12-11' }
const WEEKS = [weekById('2026-W49'), weekById('2026-W50')]

let n = 0
function tk(attrs: Partial<ChartTicket['attrs']> = {}, over: Partial<ChartTicket> = {}): ChartTicket {
  n += 1
  return {
    id: `t${n}`, receivedAt: d('2026-12-08T09:00:00Z'), status: 'IN_PROGRESS', actualEnd: null, isOutlier: false, statusRows: [],
    attrs: {
      designPartner: 'YUNGO', subcontractor: null, popZone: null, issueTopic: null, engineer: 'Ann', urgency: 'LOW',
      issueType: 'MARLIN_ISSUE', category: 'CATEGORY_1', escalationReason: null, ...attrs,
    },
    ...over,
  }
}

const run = (config: Partial<ChartConfig>, tickets: ChartTicket[]) => computeChart({ ...DEFAULT_CHART, ...config }, tickets, {
  period: W50, weeks: WEEKS, historyStart: HIST, now: NOW,
  label: (_f, k) => k || 'None', weekLabel: w => w.monday,
})

describe('sanitizeChartConfig', () => {
  it('rejects non-objects and fills bad parts with defaults', () => {
    expect(sanitizeChartConfig(null)).toBeNull()
    expect(sanitizeChartConfig('x')).toBeNull()
    expect(sanitizeChartConfig({ measure: 'nope', split: 'nope', top: 7 })).toEqual(DEFAULT_CHART)
  })
  it('keeps the chart type only when it fits the measure and split', () => {
    expect(sanitizeChartConfig({ measure: 'resolution', split: 'designPartner', type: 'donut' })!.type).toBe('bar')
    expect(sanitizeChartConfig({ measure: 'received', split: 'designPartner', type: 'line' })!.type).toBe('bar')
    expect(sanitizeChartConfig({ measure: 'received', split: 'week', type: 'line' })!.type).toBe('line')
  })
  it('drops empty, unknown and repeated filters, and dedupes values', () => {
    const c = sanitizeChartConfig({
      filters: [
        { field: 'urgency', values: ['HIGH', 'HIGH', 3] }, { field: 'urgency', values: ['LOW'] },
        { field: 'popZone', values: [] }, { field: 'password', values: ['x'] }, null,
      ],
    })!
    expect(c.filters).toEqual([{ field: 'urgency', values: ['HIGH'] }])
  })
})

describe('allowedTypes / defaultChartTitle', () => {
  it('lines and areas need weeks; donuts and stacks need counts; radar and radial compare categories', () => {
    expect(allowedTypes('received', 'week')).toEqual(['bar', 'stacked', 'line', 'area'])
    expect(allowedTypes('completion', 'week')).toEqual(['bar', 'line', 'area'])
    expect(allowedTypes('received', 'urgency')).toEqual(['bar', 'stacked', 'donut', 'radar', 'radial'])
    expect(allowedTypes('completion', 'urgency')).toEqual(['bar', 'radar', 'radial'])
  })
  it('caps the categories per type', () => {
    expect(maxCategories('donut', 10)).toBe(5)
    expect(maxCategories('radial', 10)).toBe(5)
    expect(maxCategories('radar', 20)).toBe(12)
    expect(maxCategories('bar', 20)).toBe(20)
  })
  it('describes the chart', () => {
    expect(defaultChartTitle(DEFAULT_CHART)).toBe('Tickets received by design partner')
    expect(defaultChartTitle({ ...DEFAULT_CHART, measure: 'resolution', split: 'week' })).toBe('Avg resolution time per week')
    expect(defaultChartTitle({ ...DEFAULT_CHART, split: 'week', type: 'stacked', series: 'urgency' })).toBe('Tickets received per week and urgency')
  })
})

describe('fitChartConfig', () => {
  it('gives stacked bars a series and keeps it off the split field', () => {
    expect(fitChartConfig({ ...DEFAULT_CHART, type: 'stacked', series: null }).series).toBe('urgency')
    expect(fitChartConfig({ ...DEFAULT_CHART, split: 'urgency', type: 'stacked', series: 'urgency' }).series).toBe('issueType')
  })
  it('drops the series for types that draw one', () => {
    expect(fitChartConfig({ ...DEFAULT_CHART, type: 'bar', series: 'urgency' }).series).toBeNull()
    expect(fitChartConfig({ ...DEFAULT_CHART, type: 'donut', series: 'urgency' }).series).toBeNull()
  })
  it('turns a stack of averages into bars', () => {
    expect(fitChartConfig({ ...DEFAULT_CHART, measure: 'resolution', type: 'stacked', series: 'urgency' })).toMatchObject({ type: 'bar', series: null })
  })
})

describe('computeChart by field', () => {
  it('counts per category, largest first, and leaves out tickets of other periods', () => {
    const r = run({}, [
      tk({ designPartner: 'BESIX' }), tk({ designPartner: 'YUNGO' }), tk({ designPartner: 'YUNGO' }),
      tk({ designPartner: 'HETA' }, { receivedAt: d('2026-12-01T09:00:00Z') }),
    ])
    expect(r.keys).toEqual(['YUNGO', 'BESIX'])
    expect(r.values).toEqual([2, 1])
    expect(r.overall).toBe(3)
  })
  it('folds what is past the top into Other, computed over those tickets together', () => {
    const tickets = ['A', 'A', 'A', 'B', 'B', 'C', 'D'].map(p => tk({ designPartner: p }))
    const r = run({ top: 5 }, tickets)
    expect(r.keys).toEqual(['A', 'B', 'C', 'D'])
    const donut = run({ type: 'donut', top: 5 }, [...tickets, ...['E', 'F'].map(p => tk({ designPartner: p }))])
    expect(donut.keys).toHaveLength(6)
    expect(donut.keys[5]).toBe(OTHER_KEY)
    expect(donut.values[5]).toBe(1)
    expect(donut.labels[5]).toBe('Other (1)')
  })
  it('applies filters (AND across fields, OR within one)', () => {
    const r = run({ filters: [{ field: 'urgency', values: ['HIGH', 'MEDIUM'] }, { field: 'engineer', values: ['Bob'] }] }, [
      tk({ urgency: 'HIGH', engineer: 'Bob' }), tk({ urgency: 'MEDIUM', engineer: 'Bob' }),
      tk({ urgency: 'HIGH', engineer: 'Ann' }), tk({ urgency: 'LOW', engineer: 'Bob' }),
    ])
    expect(r.overall).toBe(2)
  })
  it('groups missing values under the empty key', () => {
    const r = run({ split: 'issueTopic' }, [tk({ issueTopic: null }), tk({ issueTopic: 'Export' })])
    expect(r.labels.sort()).toEqual(['Export', 'None'])
  })
  it('splits by the status at the end of the period, not the current one', () => {
    const solvedLater = tk({}, { status: 'DONE', statusRows: [ch('2026-12-15T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    const r = run({ split: 'status' }, [solvedLater, tk()])
    expect(r.keys).toEqual(['IN_PROGRESS'])
    expect(r.values).toEqual([2])
  })
  it('counts escalations and reopenings from the history', () => {
    const esc = tk({}, { status: 'DONE', statusRows: [ch('2026-12-08T10:00:00Z', 'IN_PROGRESS', 'ESCALATED_TO_L2'), ch('2026-12-09T10:00:00Z', 'ESCALATED_TO_L2', 'DONE')] })
    expect(run({ measure: 'escalated' }, [esc, tk()]).overall).toBe(1)
    expect(run({ measure: 'reopened' }, [esc, tk({}, { status: 'REOPENED' })]).overall).toBe(1)
  })
  it('leaves out categories with nothing to average', () => {
    const solved = tk({ designPartner: 'A' }, { status: 'DONE', statusRows: [ch('2026-12-09T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    const r = run({ measure: 'resolution' }, [solved, tk({ designPartner: 'B' })])
    expect(r.keys).toEqual(['A'])
    expect(r.values[0]).toBeGreaterThan(0)
  })
})

describe('computeChart by week', () => {
  it('gives one value per chart week and marks the report weeks', () => {
    const r = run({ split: 'week' }, [tk(), tk({}, { receivedAt: d('2026-12-01T09:00:00Z') })])
    expect(r.keys).toEqual(['2026-12-04', '2026-12-11'])
    expect(r.values).toEqual([1, 1])
    expect(r.inPeriod).toEqual([false, true])
  })
  it('counts the tickets open at each Friday cut-off', () => {
    const r = run({ split: 'week', measure: 'openAtEnd' }, [tk(), tk({}, { receivedAt: d('2026-12-01T09:00:00Z') })])
    expect(r.values).toEqual([1, 2])
  })
})

describe('chartSummary / isChartEmpty', () => {
  it('names the top category and its share', () => {
    const r = run({}, [tk({ designPartner: 'YUNGO' }), tk({ designPartner: 'YUNGO' }), tk({ designPartner: 'BESIX' }), tk({ designPartner: 'HETA' })])
    expect(chartSummary(DEFAULT_CHART, r)).toBe('YUNGO has the most: 2 of 4 (50%).')
  })
  it('describes a weekly trend', () => {
    const r = run({ split: 'week' }, [tk(), tk(), tk({}, { receivedAt: d('2026-12-01T09:00:00Z') })])
    expect(chartSummary({ ...DEFAULT_CHART, split: 'week' }, r)).toBe('Tickets received rose from 1 to 2 between 2026-11-30 and 2026-12-07.')
  })
  it('knows an empty chart', () => {
    expect(isChartEmpty(run({}, []))).toBe(true)
    expect(chartSummary(DEFAULT_CHART, run({}, []))).toBeNull()
  })
})

describe('chart blocks', () => {
  it('are sanitized with their settings', () => {
    const blocks = sanitizeBlocks([
      { id: 'c', type: 'chart', chart: { measure: 'solved', split: 'urgency', type: 'line' }, title: '  Mine ', savedChartId: 'abc' },
      { id: 'x', type: 'chart', chart: 'nope' },
    ])!
    expect(blocks).toEqual([{ id: 'c', type: 'chart', chart: { ...DEFAULT_CHART, measure: 'solved', split: 'urgency' }, title: 'Mine', savedChartId: 'abc' }])
  })
})

describe('computeChart with series', () => {
  it('splits each category into series whose counts add up to the category', () => {
    const r = run({ type: 'stacked', series: 'urgency' }, [
      tk({ designPartner: 'A', urgency: 'HIGH' }), tk({ designPartner: 'A', urgency: 'LOW' }), tk({ designPartner: 'A', urgency: 'LOW' }),
      tk({ designPartner: 'B', urgency: 'HIGH' }),
    ])
    expect(r.keys).toEqual(['A', 'B'])
    // High and Low tie at 2 tickets each: ties sort by name.
    expect(r.series!.map(s => s.key)).toEqual(['HIGH', 'LOW'])
    expect(r.matrix).toEqual([[1, 1], [2, 0]])
    r.keys.forEach((_, i) => expect(r.matrix!.reduce((n, row) => n + (row[i] ?? 0), 0)).toBe(r.values[i]))
  })
  it('keeps 5 series and folds the rest into Other', () => {
    const tickets = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((p, i) => tk({ designPartner: p, engineer: `E${i}` }))
    const r = run({ split: 'week', type: 'line', series: 'designPartner' }, tickets)
    expect(r.series).toHaveLength(6)
    expect(r.series![5]).toEqual({ key: OTHER_KEY, label: 'Other (2)' })
    expect(r.matrix![5]).toEqual([0, 2])
  })
  it('sanitizes a series on a type that does not use one', () => {
    expect(sanitizeChartConfig({ type: 'radial', series: 'urgency' })!.series).toBeNull()
    expect(sanitizeChartConfig({ split: 'week', type: 'area', series: 'urgency' })!.series).toBe('urgency')
  })
})
