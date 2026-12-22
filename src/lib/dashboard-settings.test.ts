import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, SETTING_DEFS, validateSettings } from '@/lib/dashboard-settings'

describe('dashboard settings registry', () => {
  it('has the nine Phase 1 thresholds with their agreed defaults', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      agingEdgeLow: 1, agingEdgeHigh: 3, reminderAfterDays: 3, reopenWindowDays: 3, l2ReturnedUnansweredDays: 1,
      firstReplyPromiseDays: 3, l2AgeEdgeShort: 5, l2AgeEdgeLong: 20, trendWeeks: 12,
      escMinL1Hours: 2, escTopicL1Percent: 60, escOverdueHours: 4, escLateDays: 10, escSampleRatePercent: 20,
      escContestDays: 5, escEnforceRouting: 0, escDayStartHour: 9, escDayEndHour: 17,
    })
    for (const d of SETTING_DEFS) expect(d.defaultValue >= d.min && d.defaultValue <= d.max).toBe(true)
  })
  it('has the escalation review defaults', () => {
    expect(DEFAULT_SETTINGS.escSampleRatePercent).toBe(20)
  })
})

describe('escalation review working day', () => {
  it('rejects a start hour at or after the end hour', () => {
    const r = validateSettings({ escDayStartHour: 18 }, DEFAULT_SETTINGS)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.escDayStartHour).toBeTruthy()
  })
})

describe('validateSettings', () => {
  it('accepts a valid change', () => {
    expect(validateSettings({ reopenWindowDays: 5 })).toEqual({ ok: true, values: { reopenWindowDays: 5 } })
  })
  it('rejects unknown keys, non-integers and out-of-range values', () => {
    const r = validateSettings({ nope: 1, reminderAfterDays: 2.5, trendWeeks: 3 })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(['nope', 'reminderAfterDays', 'trendWeeks'])
    }
  })
  it('keeps the aging edges in order, against the current values', () => {
    const r = validateSettings({ agingEdgeLow: 3 }) // current high = 3
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.agingEdgeLow).toMatch(/lower than/)
    const both = validateSettings({ agingEdgeLow: 6, agingEdgeHigh: 4 })
    expect(both.ok).toBe(false)
    if (!both.ok) expect(both.errors.agingEdgeHigh).toMatch(/higher than/)
  })
  it('keeps the L2 age edges in order', () => {
    const r = validateSettings({ l2AgeEdgeLong: 5 }) // current short = 5
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.l2AgeEdgeLong).toMatch(/higher than/)
    expect(validateSettings({ l2AgeEdgeShort: 10, l2AgeEdgeLong: 40 }).ok).toBe(true)
  })
})
