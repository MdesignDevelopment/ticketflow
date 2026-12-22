import { describe, it, expect } from 'vitest'
import {
  ageingPreview, dayName, l2Groups, promisePreview, reminderPreview, reopenPreview, returnedPreview, timelineDays, trendPreview,
  type Part, type Timeline,
} from './previews'
import { bounds } from './SettingsForm'

const text = (parts: Part[]) => parts.map(p => p.text).join('')
const strip = (tl: Timeline) => tl.cells.map(c => `${c.tone}${c.text ? `:${c.text}` : ''}`)

describe('previews', () => {
  it('day names', () => {
    expect([dayName(0), dayName(4), dayName(5), dayName(11)]).toEqual(['Monday', 'Friday', 'next Monday', 'Tuesday in 2 weeks'])
    expect([timelineDays(3), timelineDays(9), timelineDays(30)]).toEqual([10, 15, 20])
  })
  it('ticket ageing: new while age ≤ low, old once age > high', () => {
    const p = ageingPreview(1, 3)
    expect(text(p.sentence)).toBe('A ticket opened on Monday is new until Tuesday and listed as old from Friday.')
    expect(strip(p).slice(0, 6)).toEqual(['new:Open', 'new', 'blank', 'blank', 'old:Old', 'old'])
  })
  it('reminder on the n-th day of waiting', () => {
    const p = reminderPreview(3)
    expect(text(p.sentence)).toBe('Waiting for the partner since Monday → reminder sent on Thursday.')
    expect(strip(p).slice(0, 5)).toEqual(['blank:Wait', 'blank', 'blank', 'mark:Remind', 'after'])
  })
  it('reopen window through the n-th business day', () => {
    const p = reopenPreview(3)
    expect(text(p.sentence)).toBe('Solved on Monday → can be reopened until Thursday, closed after that.')
    expect(strip(p).slice(0, 5)).toEqual(['new:Solved', 'new', 'new', 'new', 'after:Closed'])
  })
  it('back from L2: flagged after more than n days', () => {
    const p = returnedPreview(1)
    expect(text(p.sentence)).toBe('Returned by L2 on Monday, nothing done → flagged on Wednesday.')
    expect(strip(p).slice(0, 4)).toEqual(['blank:Back', 'blank', 'old:Flag', 'after'])
  })
  it('first-reply promise', () => {
    const p = promisePreview(3)
    expect(text(p.sentence)).toBe('Opened on Monday → answer due by the end of Thursday.')
    expect(strip(p).slice(0, 5)).toEqual(['new:Open', 'new', 'new', 'new:Due', 'old:Late'])
    expect(p.label).toBe('Within promise · resolved within 3 business days')
    expect(promisePreview(1).label).toBe('Within promise · resolved within 1 business day')
  })
  it('L2 age groups count today’s queue as the Escalations tab does', () => {
    const g = l2Groups(5, 20, [0, 4, 5, 20, 21, 60])
    expect(text(g.sentence)).toBe('Recent under 5 business days · in between · old over 20.')
    expect(g.today).toEqual({ recent: 2, between: 2, old: 2, open: 6 })
    expect(g.scale).toBe(30)
    expect(g.segments.reduce((a, b) => a + b, 0)).toBeCloseTo(100)
  })
  it('weeks in trend charts', () => {
    const w = trendPreview(3, [1, 2, 3, 4, 5])
    expect(text(w.sentence)).toBe('Weekly charts show the last 3 full weeks.')
    expect(w.weeks).toEqual([3, 4, 5])
  })
  it('paired values can’t cross', () => {
    const v = { agingEdgeLow: 1, agingEdgeHigh: 3, l2AgeEdgeShort: 5, l2AgeEdgeLong: 20 } as Parameters<typeof bounds>[1]
    expect(bounds('agingEdgeLow', v)).toEqual({ min: 0, max: 2 })
    expect(bounds('agingEdgeHigh', v)).toEqual({ min: 2, max: 30 })
    expect(bounds('l2AgeEdgeLong', v)).toEqual({ min: 6, max: 250 })
  })
})
