import { describe, expect, it } from 'vitest'
import { shapeAging, shapeOnHold, type RawOpenTicket, type RawReminderTicket } from './getDailyOpsData'

const NOW = new Date('2026-12-16T10:00:00+01:00') // Wed 16 Dec 2026
const t = (id: string, over: Partial<RawReminderTicket> = {}): RawReminderTicket => ({
  id, ticketNumber: `#${id}`, designPartner: 'P', issueTopic: null, status: 'IN_PROGRESS', urgency: 'LOW',
  receivedAt: new Date('2026-12-15T09:00:00+01:00'), createdAt: new Date('2026-12-15T09:00:00+01:00'),
  engineerId: 'e', engineer: { name: 'E' }, onHoldAt: null, onHoldReason: null, lastReminderAt: null,
  updatedAt: new Date('2026-12-15T09:00:00+01:00'), ...over,
})

describe('aging.dueTomorrow', () => {
  it('lists tickets aged exactly the high edge today (late on the next business day)', () => {
    const raw: RawOpenTicket[] = [
      t('three', { receivedAt: new Date('2026-12-11T09:00:00+01:00') }), // Fri → Wed = 3 business days
      t('four', { receivedAt: new Date('2026-12-10T09:00:00+01:00') }), // 4 → already late
      t('one'),
    ]
    const a = shapeAging(raw, NOW, 1, 3)
    expect(a.dueTomorrow).toEqual({ count: 1, ticketIds: ['three'] })
    expect(a.byDay[3].inProgress).toEqual(['three'])
    expect(a.byDay[4].inProgress).toEqual(['four'])
    expect(a.byDay[1].inProgress).toEqual(['one'])
  })
})

describe('shapeOnHold', () => {
  it('groups on-hold tickets by reason, NOT_SET for none, biggest first, with the longest wait', () => {
    const h = (id: string, reason: string | null, since: string) =>
      t(id, { status: 'ON_HOLD', onHoldReason: reason, onHoldAt: new Date(since) })
    const r = shapeOnHold([
      h('a', null, '2026-12-14T09:00:00+01:00'),
      h('b', null, '2026-12-10T09:00:00+01:00'),
      h('c', 'WAITING_INTERNAL', '2026-12-15T09:00:00+01:00'),
      t('d'),
    ], NOW)
    expect(r.count).toBe(3)
    expect(r.byReason.map(x => [x.reason, x.count, x.longestDays])).toEqual([['NOT_SET', 2, 4], ['WAITING_INTERNAL', 1, 1]])
  })
})
