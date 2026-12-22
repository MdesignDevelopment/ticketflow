import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './dashboard-settings'
import { METRIC_IDS, metricDefinition } from './metric-definitions'

describe('metricDefinition', () => {
  it.each(METRIC_IDS)('%s has a title and a text', id => {
    const d = metricDefinition(id, DEFAULT_SETTINGS)
    expect(d.title.trim()).not.toBe('')
    expect(d.text.trim()).not.toBe('')
  })

  it('interpolates changed settings', () => {
    const s = { ...DEFAULT_SETTINGS, reminderAfterDays: 5, reopenWindowDays: 7, l2ReturnedUnansweredDays: 4, agingEdgeLow: 2, agingEdgeHigh: 9, l2AgeEdgeShort: 6, l2AgeEdgeLong: 31 }
    expect(metricDefinition('remindersDue', s).text).toContain('5 business days')
    expect(metricDefinition('reopenRate', s).text).toContain('7 business days')
    expect(metricDefinition('closingToday', s).text).toContain('7 business days')
    expect(metricDefinition('returnedFromL2', s).text).toContain('4 business days')
    expect(metricDefinition('aging', s).text).toContain('more than 9 business days')
    expect(metricDefinition('oldTickets', s).text).toContain('9 business days')
    expect(metricDefinition('l2Age', s).text).toContain('under 6 business days')
    expect(metricDefinition('l2Age', s).text).toContain('over 31 business days')
  })

  it('uses the singular for one day', () => {
    const s = { ...DEFAULT_SETTINGS, reminderAfterDays: 1 }
    expect(metricDefinition('remindersDue', s).text).toContain('1 business day or more')
  })
})
