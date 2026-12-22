import { describe, it, expect } from 'vitest'
import { readSnapshot } from './report-snapshot'

const figures = { historyStart: null, current: { received: { count: 0, ids: [] } }, previous: null, weeks: [], split: {}, generatedAt: 'x' }

describe('readSnapshot', () => {
  it('returns null for missing or malformed JSON', () => {
    expect(readSnapshot(null)).toBeNull()
    expect(readSnapshot('x')).toBeNull()
    expect(readSnapshot({})).toBeNull()
    expect(readSnapshot({ current: {}, weeks: 'no', split: {} })).toBeNull()
  })
  it('reads the ticket figures', () => {
    expect(readSnapshot(figures)).toEqual(figures)
  })
  it('drops the incidents and activities of reports frozen when those existed', () => {
    const extras = {
      incidents: [{ id: 'i', startDay: '2026-12-01', endDay: '2026-12-01', title: 'Down', type: 'OUTAGE', weekIds: ['2026-W49'] }],
      activities: { count: 1, totalHours: 4, byType: [], byProject: [], byEngineer: [] },
      previousActivities: null,
    }
    const s = readSnapshot({ ...figures, extras })!
    expect(s).not.toHaveProperty('extras')
    expect(s).toEqual(figures)
  })
})
