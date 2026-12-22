import { describe, it, expect } from 'vitest'
import { ALLOWED_VERDICTS, ACTION_STATE, routeFor, isOverdue, isLate, canContest } from './routing'
import { ROUTE_FAST_LANE_MIN as FAST, ROUTE_REVIEW_MIN as REVIEW } from './evidence'

describe('routeFor', () => {
  const cells: Array<[number, 'high' | 'normal' | 'low' | 'notEnough', string]> = [
    [FAST, 'high', 'FAST_LANE'], [55, 'high', 'FAST_LANE'], [REVIEW - 1, 'high', 'REVIEW'],
    [FAST, 'normal', 'FAST_LANE'], [FAST - 1, 'normal', 'REVIEW'], [REVIEW, 'normal', 'REVIEW'], [REVIEW - 1, 'normal', 'REWORK'],
    [100, 'low', 'REVIEW'], [REVIEW, 'low', 'REVIEW'], [10, 'low', 'REWORK'],
    [FAST, 'notEnough', 'FAST_LANE'], [50, 'notEnough', 'REVIEW'], [20, 'notEnough', 'REWORK'],
  ]
  it.each(cells)('evidence %i, band %s -> %s', (e, band, expected) => {
    expect(routeFor(e, band, false)).toBe(expected)
  })
  it('urgent turns REWORK into REVIEW', () => {
    expect(routeFor(35, 'normal', true)).toBe('REVIEW')
    expect(routeFor(80, 'normal', true)).toBe('FAST_LANE')
  })
})

describe('ALLOWED_VERDICTS / ACTION_STATE', () => {
  it('APPROVE excludes NOT_VALID', () => {
    expect(ALLOWED_VERDICTS.APPROVE).not.toContain('NOT_VALID')
  })
  it('SEND_BACK excludes VALID', () => {
    expect(ALLOWED_VERDICTS.SEND_BACK).not.toContain('VALID')
  })
  it('SOLVE allows all four, ASSIGN excludes VALID', () => {
    expect(ALLOWED_VERDICTS.SOLVE).toHaveLength(4)
    expect(ALLOWED_VERDICTS.ASSIGN).toEqual(['VALID_WRONG_ROUTE', 'PARTLY_VALID', 'NOT_VALID'])
  })
  it('maps actions to states', () => {
    expect(ACTION_STATE).toEqual({
      APPROVE: 'APPROVED', ASSIGN: 'ASSIGNED', SOLVE: 'SOLVED_BY_REVIEWER', SEND_BACK: 'SENT_BACK',
    })
  })
})

describe('isOverdue', () => {
  it('Mon 09:00 to Mon 13:30 with 4 hours is overdue', () => {
    // 2026-12-14 is a Monday, CET = UTC+1
    const from = new Date('2026-12-14T08:00:00Z')
    const now = new Date('2026-12-14T12:30:00Z')
    expect(isOverdue(from, now, 4, 9, 17)).toBe(true)
    expect(isOverdue(from, now, 5, 9, 17)).toBe(false)
  })
})

describe('isLate', () => {
  it('compares business days from L1 start to request', () => {
    const l1 = new Date('2026-12-07T09:00:00Z') // Mon
    expect(isLate(l1, new Date('2026-12-14T09:00:00Z'), 5)).toBe(false) // 5 days
    expect(isLate(l1, new Date('2026-12-15T09:00:00Z'), 5)).toBe(true) // 6 days
  })
})

describe('canContest', () => {
  const decided = new Date('2026-12-07T09:00:00Z') // Mon 10:00 Brussels
  it('day 5 is allowed, day 6 is not', () => {
    expect(canContest(decided, new Date('2026-12-14T09:00:00Z'), 5, false)).toBe(true)
    expect(canContest(decided, new Date('2026-12-15T09:00:00Z'), 5, false)).toBe(false)
  })
  it('already contested is never allowed', () => {
    expect(canContest(decided, new Date('2026-12-08T09:00:00Z'), 5, true)).toBe(false)
  })
})
