import { describe, it, expect } from 'vitest'
import { shapeNotStarted, shapeWorkload, teamAverage, waitingTime, type RawOpenTicket } from './getDailyOpsData'

function t(over: Partial<RawOpenTicket>): RawOpenTicket {
  return {
    id: 'x', ticketNumber: 'T-1', designPartner: 'P', issueTopic: null, status: 'NOT_YET_STARTED', urgency: 'LOW',
    receivedAt: new Date('2026-12-14T09:00:00Z'), createdAt: new Date('2026-12-14T09:00:00Z'),
    engineerId: 'e1', engineer: { name: 'Eve' }, ...over,
  }
}

describe('waitingTime', () => {
  it('weekend receipt (Sat 18:00) checked Mon 10:00 -> 0 business days, 10 hours since Mon 00:00', () => {
    // 2026-12-12 is a Saturday; Brussels is UTC+1 in December.
    const r = waitingTime(new Date('2026-12-12T17:00:00Z'), new Date('2026-12-14T09:00:00Z'))
    expect(r).toEqual({ waitingDays: 0, waitingHours: 10 })
  })
  it('counts business days', () => {
    const r = waitingTime(new Date('2026-12-09T09:00:00Z'), new Date('2026-12-14T09:00:00Z'))
    expect(r.waitingDays).toBe(3)
  })
})

describe('shapeNotStarted', () => {
  it('keeps only not-started tickets, oldest first, trims topic', () => {
    const now = new Date('2026-12-15T09:00:00Z')
    const s = shapeNotStarted([
      t({ id: 'new', receivedAt: new Date('2026-12-14T09:00:00Z') }),
      t({ id: 'old', receivedAt: null, createdAt: new Date('2026-12-01T09:00:00Z'), issueTopic: '  Billing ' }),
      t({ id: 'wip', status: 'IN_PROGRESS' }),
    ], now)
    expect(s.count).toBe(2)
    expect(s.tickets.map(x => x.id)).toEqual(['old', 'new'])
    expect(s.tickets[0].topic).toBe('Billing')
    expect(s.tickets[1].waitingDays).toBe(1)
  })
})

describe('shapeWorkload', () => {
  it('sorts fewest open first then name, includes idle engineers and non-listed owners, ignores L2', () => {
    const w = shapeWorkload(
      [{ id: 'e1', name: 'Eve' }, { id: 'e2', name: 'Adam' }, { id: 'e3', name: 'Zed' }],
      [
        t({ id: '1', engineerId: 'e1' }),
        t({ id: '2', engineerId: 'e1', status: 'ON_HOLD' }),
        t({ id: '3', engineerId: 'e2', status: 'REOPENED' }),
        t({ id: '4', engineerId: 'e2', status: 'ESCALATED_TO_L2' }),
        t({ id: '5', engineerId: 'adm', engineer: { name: 'Boss' } }),
      ],
    )
    expect(w.rows.map(r => [r.name, r.open])).toEqual([['Zed', 0], ['Adam', 1], ['Boss', 1], ['Eve', 2]])
    expect(w.rows[3].byStatus.ON_HOLD).toBe(1)
    expect(w.rows[3].ticketIds).toEqual(['1', '2'])
    expect(w.teamAverage).toBe(1)
  })
})

describe('teamAverage', () => {
  it('rounds to one decimal and handles empty', () => {
    expect(teamAverage([{ open: 4 }, { open: 4 }, { open: 5 }])).toBe(4.3)
    expect(teamAverage([])).toBe(0)
  })
})
