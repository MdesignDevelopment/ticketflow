import { describe, it, expect } from 'vitest'
import { credibilityOf, teamRate } from '@/lib/escalation/credibility'
import { buildQuality, type QualityEntry, type QualityInput, type QualityRequest } from './build'

const NOW = new Date('2026-12-22T15:00:00Z')
const FROM = new Date('2026-11-30T23:00:00Z')
const TO = new Date('2026-12-31T22:59:59Z')
const at = (d: string) => new Date(`2026-12-${d}Z`)

const entry = (verdict: string, source: string, byId: string | null, createdAt: Date): QualityEntry =>
  ({ verdict, source, weight: 1, byId, createdAt })

function req(id: string, over: Partial<QualityRequest>): QualityRequest {
  return {
    requestId: id, engineerId: 'e1', requestedAt: at('02T09:00:00'), selfApproved: false, state: 'PENDING',
    contestedAt: null, entries: [], ticketId: `t-${id}`, reason: 'OTHER', route: 'REVIEW', suggestedRoute: 'REVIEW',
    late: false, autoWithdrawn: false,
    ...over,
  }
}

// Engineers e1 Zoe and e2 Adam; reviewers r1 Rita and r2 Bob; a1 Ann (admin) settles a contest.
const SIX: QualityRequest[] = [
  req('q1', { engineerId: 'e1', reason: 'NEEDS_L2_RIGHTS', state: 'APPROVED', requestedAt: at('02T09:00:00'),
    entries: [entry('VALID', 'REVIEWER', 'r1', at('02T11:00:00'))] }),
  req('q2', { engineerId: 'e1', ticketId: 't2', reason: 'SYSTEM_BUG', state: 'SENT_BACK', suggestedRoute: 'REWORK',
    requestedAt: at('03T09:00:00'), contestedAt: at('04T09:00:00'),
    entries: [entry('NOT_VALID', 'REVIEWER', 'r2', at('03T11:00:00')), entry('PARTLY_VALID', 'CONTEST', 'a1', at('05T09:00:00'))] }),
  req('q3', { engineerId: 'e1', ticketId: 't2', reason: 'SYSTEM_BUG', state: 'PENDING', late: true, requestedAt: at('10T09:00:00') }),
  req('q4', { engineerId: 'e2', reason: 'NEEDS_L2_RIGHTS', state: 'ASSIGNED', suggestedRoute: 'FAST_LANE',
    requestedAt: at('11T09:00:00'), entries: [entry('VALID_WRONG_ROUTE', 'REVIEWER', 'r1', at('11T10:00:00'))] }),
  req('q5', { engineerId: 'e2', reason: 'OTHER', state: 'WITHDRAWN', requestedAt: at('12T09:00:00') }),
  req('q6', { engineerId: 'e2', reason: 'OTHER', state: 'WITHDRAWN', autoWithdrawn: true, requestedAt: at('14T09:00:00') }),
]

function input(requests: QualityRequest[]): QualityInput {
  return {
    requests,
    users: [{ id: 'e1', name: 'Zoe' }, { id: 'e2', name: 'Adam' }],
    names: { e1: 'Zoe', e2: 'Adam', r1: 'Rita', r2: 'Bob', a1: 'Ann' },
    now: NOW, from: FROM, to: TO, overdueHours: 8, startHour: 9, endHour: 17,
  }
}

describe('buildQuality', () => {
  const data = buildQuality(input(SIX))

  it('totals the period', () => {
    expect(data.totals).toEqual({
      requests: 6, approved: 1, sentBack: 1, assigned: 1, solvedByReviewer: 0, withdrawn: 1, solvedWhilePending: 1,
      pending: 1, overdue: 1, validRate: 0.75,
    })
  })

  it('splits verdicts by reason, in the reasons order', () => {
    expect(data.byReason).toEqual([
      { reason: 'NEEDS_L2_RIGHTS', requests: 2, valid: 1, partly: 0, notValid: 0 },
      { reason: 'SYSTEM_BUG', requests: 2, valid: 0, partly: 1, notValid: 0 },
      { reason: 'OTHER', requests: 2, valid: 0, partly: 0, notValid: 0 },
    ])
  })

  it('lists engineers by name with period counts and all-time credibility', () => {
    expect(data.engineers.map(e => e.name)).toEqual(['Adam', 'Zoe'])
    const [adam, zoe] = data.engineers
    expect(zoe).toMatchObject({ id: 'e1', requests: 3, valid: 1, partly: 1, notValid: 0, late: 1, reRequests: 1 })
    expect(adam).toMatchObject({ id: 'e2', requests: 3, valid: 0, partly: 0, notValid: 0, late: 0, reRequests: 0 })
    const team = teamRate(SIX, NOW)
    const c = credibilityOf(SIX.filter(r => r.engineerId === 'e1'), team, NOW)
    expect(zoe.credibility).toBeCloseTo(c.score, 10)
    expect(zoe.confidence).toBeCloseTo(c.confidence, 10)
    expect(zoe.band).toBe('notEnough')
    expect(adam.confidence).toBe(0)
  })

  it('counts reviewer decisions and the one overturned verdict', () => {
    expect(data.reviewers).toEqual([
      { id: 'r2', name: 'Bob', decisions: 1, valid: 0, partly: 0, notValid: 1, wrongRoute: 0, overturned: 1 },
      { id: 'r1', name: 'Rita', decisions: 2, valid: 1, partly: 0, notValid: 0, wrongRoute: 1, overturned: 0 },
    ])
  })

  it('compares the suggested route with the decision', () => {
    expect(data.routeMatch).toEqual({ compared: 3, matched: 2 })
  })
})

describe('buildQuality edges', () => {
  it('counts a manual withdrawal in withdrawn only', () => {
    const { totals } = buildQuality(input([req('w', { state: 'WITHDRAWN' })]))
    expect(totals).toEqual({
      requests: 1, approved: 0, sentBack: 0, assigned: 0, solvedByReviewer: 0, withdrawn: 1, solvedWhilePending: 0,
      pending: 0, overdue: 0, validRate: null,
    })
  })

  it('keeps requests outside the period out of the counts but in the credibility', () => {
    const old = req('old', { engineerId: 'e2', state: 'SOLVED_BY_REVIEWER', requestedAt: new Date('2026-11-20T09:00:00Z'),
      entries: [entry('VALID', 'REVIEWER', 'r2', new Date('2026-11-20T10:00:00Z'))] })
    const data = buildQuality(input([...SIX, old]))
    expect(data.totals.requests).toBe(6)
    expect(data.reviewers.find(r => r.id === 'r2')?.decisions).toBe(1)
    const adam = data.engineers.find(e => e.id === 'e2')!
    expect(adam.requests).toBe(3)
    expect(adam.confidence).toBeGreaterThan(0)
  })

  it('does not count a contest that kept the verdict as overturned', () => {
    const kept = req('k', { state: 'SENT_BACK', contestedAt: at('04T09:00:00'),
      entries: [entry('NOT_VALID', 'REVIEWER', 'r2', at('03T11:00:00')), entry('NOT_VALID', 'CONTEST', 'a1', at('05T09:00:00'))] })
    expect(buildQuality(input([kept])).reviewers).toEqual([
      { id: 'r2', name: 'Bob', decisions: 1, valid: 0, partly: 0, notValid: 1, wrongRoute: 0, overturned: 0 },
    ])
  })
})
