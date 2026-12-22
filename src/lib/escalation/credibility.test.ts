import { describe, it, expect } from 'vitest'
import {
  decayedWeight,
  effectiveVerdict,
  teamRate,
  credibilityOf,
  type ScoredRequest,
} from './credibility'

const NOW = new Date('2026-12-14T10:00:00Z')

function req(over: Partial<ScoredRequest> = {}, verdict = 'VALID', at: Date = NOW): ScoredRequest {
  return {
    requestId: 'r',
    engineerId: 'e',
    requestedAt: at,
    selfApproved: false,
    state: 'APPROVED',
    contestedAt: null,
    entries: [{ verdict, source: 'REVIEWER', weight: 1, createdAt: at }],
    ...over,
  }
}

describe('decayedWeight', () => {
  it('halves at 90 days', () => {
    const at = new Date(NOW.getTime() - 90 * 86400000)
    expect(decayedWeight(1, at, NOW)).toBeCloseTo(0.5, 6)
  })
  it('quarters again at 180 days', () => {
    const at = new Date(NOW.getTime() - 180 * 86400000)
    expect(decayedWeight(0.5, at, NOW)).toBeCloseTo(0.125, 6)
  })
})

describe('effectiveVerdict', () => {
  it('latest entry wins', () => {
    const r = req({
      entries: [
        { verdict: 'NOT_VALID', source: 'REVIEWER', weight: 1, createdAt: new Date('2026-12-01T10:00:00Z') },
        { verdict: 'VALID', source: 'REVIEWER', weight: 1, createdAt: new Date('2026-12-02T10:00:00Z') },
      ],
    })
    expect(effectiveVerdict(r)).toEqual({ value: 1, weight: 1 })
  })
  it('a CONTEST entry overrides a REVIEWER entry', () => {
    const r = req({
      contestedAt: new Date('2026-12-02T09:00:00Z'),
      entries: [
        { verdict: 'NOT_VALID', source: 'REVIEWER', weight: 1, createdAt: new Date('2026-12-01T10:00:00Z') },
        { verdict: 'PARTLY_VALID', source: 'CONTEST', weight: 1.5, createdAt: new Date('2026-12-03T10:00:00Z') },
      ],
    })
    expect(effectiveVerdict(r)).toEqual({ value: 0.5, weight: 1.5 })
  })
  it('is null while a contest is open', () => {
    const r = req({
      contestedAt: new Date('2026-12-02T09:00:00Z'),
      entries: [{ verdict: 'NOT_VALID', source: 'REVIEWER', weight: 1, createdAt: new Date('2026-12-01T10:00:00Z') }],
    })
    expect(effectiveVerdict(r)).toBeNull()
  })
  it('is null when self-approved', () => {
    expect(effectiveVerdict(req({ selfApproved: true }))).toBeNull()
  })
  it('is null for VALID_WRONG_ROUTE', () => {
    expect(effectiveVerdict(req({}, 'VALID_WRONG_ROUTE'))).toBeNull()
  })
  it('is null when withdrawn or without entries', () => {
    expect(effectiveVerdict(req({ state: 'WITHDRAWN' }))).toBeNull()
    expect(effectiveVerdict(req({ entries: [] }))).toBeNull()
  })
})

describe('teamRate', () => {
  it('falls back to 0.75 under 10 verdicts', () => {
    expect(teamRate(Array.from({ length: 9 }, () => req()), NOW)).toBe(0.75)
  })
  it('is 1 for 10 VALID', () => {
    expect(teamRate(Array.from({ length: 10 }, () => req()), NOW)).toBeCloseTo(1, 6)
  })
  it('ignores requests older than 365 days', () => {
    const old = new Date(NOW.getTime() - 400 * 86400000)
    expect(teamRate(Array.from({ length: 10 }, () => req({}, 'VALID', old)), NOW)).toBe(0.75)
  })
})

describe('credibilityOf', () => {
  it('scores four fresh verdicts against the team rate', () => {
    const mine = [req({}, 'VALID'), req({}, 'NOT_VALID'), req({}, 'NOT_VALID'), req({}, 'PARTLY_VALID')]
    const c = credibilityOf(mine, 0.78, NOW)
    expect(c.score).toBeCloseTo(0.6, 3)
    expect(c.confidence).toBeCloseTo(0.444, 3)
    expect(c.band).toBe('notEnough')
    expect(c.counted).toBe(4)
  })
  it('with no verdicts equals the team rate', () => {
    const c = credibilityOf([], 0.78, NOW)
    expect(c.score).toBe(0.78)
    expect(c.confidence).toBe(0)
    expect(c.counted).toBe(0)
  })
  it('bands high and low once confident', () => {
    const good = credibilityOf(Array.from({ length: 10 }, () => req()), 0.75, NOW)
    expect(good.band).toBe('high')
    const bad = credibilityOf(Array.from({ length: 10 }, () => req({}, 'NOT_VALID')), 0.75, NOW)
    expect(bad.band).toBe('low')
    const mid = credibilityOf(
      [...Array.from({ length: 6 }, () => req()), ...Array.from({ length: 4 }, () => req({}, 'NOT_VALID'))],
      0.5,
      NOW,
    )
    expect(mid.band).toBe('normal')
  })
})
