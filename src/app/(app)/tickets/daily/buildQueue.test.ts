import { describe, expect, it } from 'vitest'
import { buildQueue, shapeAging, shapeNotStarted, shapeUrgent, shapeWorkload, type RawOpenTicket } from './getDailyOpsData'
import type { RemindersSection, ReturnedSection } from './types'

const NOW = new Date('2026-12-15T10:00:00+01:00') // Tue 15 Dec 2026

const t = (id: string, over: Partial<RawOpenTicket> = {}): RawOpenTicket => ({
  id, ticketNumber: `#${id}`, designPartner: 'P', issueTopic: null, status: 'NOT_YET_STARTED', urgency: 'LOW',
  receivedAt: new Date('2026-12-14T09:00:00+01:00'), createdAt: new Date('2026-12-14T09:00:00+01:00'),
  engineerId: 'e1', engineer: { name: 'Eng' }, ...over,
})
const none = { reminders: { count: 0, tickets: [] } as RemindersSection, returned: { count: 0, tickets: [] } as ReturnedSection }

function queueOf(raw: RawOpenTicket[], extra: Partial<typeof none> = {}) {
  return buildQueue(raw, {
    notStarted: shapeNotStarted(raw, NOW), urgent: shapeUrgent(raw, NOW), aging: shapeAging(raw, NOW, 1, 3), ...none, ...extra,
  }, NOW)
}

describe('buildQueue', () => {
  it('shows an urgent, not-started ticket once with both reasons, urgent first', () => {
    const q = queueOf([t('31905', { urgency: 'HIGH', receivedAt: new Date('2026-12-11T13:29:00+01:00') })])
    expect(q.tickets).toHaveLength(1)
    expect(q.tickets[0].reasons).toEqual(['urgent', 'notStarted'])
    expect(q.tickets[0].urgentOverdue).toBe(true)
    expect(q.tickets[0].rank).toBe(0)
    expect(q.counts).toMatchObject({ urgent: 1, notStarted: 1, old: 0 })
  })

  it('orders by severity, then oldest received', () => {
    const q = queueOf([
      t('ns-new', { receivedAt: new Date('2026-12-15T08:00:00+01:00') }),
      t('old', { status: 'IN_PROGRESS', receivedAt: new Date('2026-12-07T09:00:00+01:00') }),
      t('urg-today', { urgency: 'HIGH', receivedAt: new Date('2026-12-15T08:30:00+01:00') }),
      t('ns-older', { receivedAt: new Date('2026-12-14T08:00:00+01:00') }),
    ])
    expect(q.tickets.map(x => x.id)).toEqual(['urg-today', 'old', 'ns-older', 'ns-new'])
    expect(q.tickets[0].urgentOverdue).toBe(false)
    expect(q.tickets[0].rank).toBe(1)
  })

  it('ranks a flagged L2 return above old tickets and keeps every reason', () => {
    const raw = [t('back', { status: 'IN_PROGRESS', receivedAt: new Date('2026-12-01T09:00:00+01:00') })]
    const q = queueOf(raw, {
      returned: { count: 1, tickets: [{ id: 'back', ticketNumber: '#back', partner: 'P', topic: null, owner: 'Eng', returnedAt: '', status: 'IN_PROGRESS', daysSince: 3, flagged: true }] },
    })
    expect(q.tickets[0].reasons).toEqual(['returned', 'old'])
    expect(q.tickets[0].rank).toBe(2)
    expect(q.tickets[0].returned).toEqual({ daysSince: 3, flagged: true })
  })

  it('gives every row an age, including reminder rows', () => {
    const raw = [t('rem', { status: 'ON_HOLD', receivedAt: new Date('2026-12-08T09:00:00+01:00') })]
    const q = queueOf(raw, {
      reminders: { count: 1, tickets: [{ id: 'rem', ticketNumber: '#rem', partner: 'P', topic: null, owner: 'Eng', onHoldSince: '', lastReminderAt: null, waitingDays: 4 }] },
    })
    expect(q.tickets[0].reasons).toEqual(['reminder'])
    expect(q.tickets[0].ageDays).toBe(5)
    expect(q.tickets[0].reminder).toEqual({ waitingDays: 4, lastReminderAt: null })
  })
})

describe('shapeWorkload (who has room)', () => {
  it('sorts fewest open first and flags rows above 150% of the average', () => {
    const users = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
    const raw = [...Array(6)].map((_, i) => t(`x${i}`, { engineerId: 'a', status: 'IN_PROGRESS' })).concat([t('y', { engineerId: 'b' })])
    const w = shapeWorkload(users, raw)
    expect(w.rows.map(r => r.name)).toEqual(['C', 'B', 'A'])
    expect(w.teamAverage).toBe(2.3)
    expect(w.highLoadAbove).toBe(3.5)
    expect(w.rows.map(r => r.highLoad)).toEqual([false, false, true])
  })
  it('puts engineers who are away last, with the reason, whatever their load', () => {
    const users = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
    const raw = [t('x', { engineerId: 'b' }), t('y', { engineerId: 'b' })]
    const w = shapeWorkload(users, raw, new Map([['a', 'On leave until 3 Jan 2027']]))
    expect(w.rows.map(r => r.name)).toEqual(['C', 'B', 'A'])
    expect(w.rows.map(r => r.away)).toEqual([null, null, 'On leave until 3 Jan 2027'])
  })
  it('shows upcoming leave without moving the row, and not for someone already away', () => {
    const users = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
    const w = shapeWorkload(users, [], new Map([['a', 'On leave until 3 Jan 2027']]), new Map([['a', 'On a project from 5 Jan 2027'], ['b', 'On leave from 24 Dec 2026']]))
    expect(w.rows.map(r => [r.name, r.awaySoon])).toEqual([['B', 'On leave from 24 Dec 2026'], ['A', null]])
  })
})
