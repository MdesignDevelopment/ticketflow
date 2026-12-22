import { describe, it, expect } from 'vitest'
import {
  agingLabels, shapeAging, shapeClosing, shapeReminders, shapeReturned, shapeUrgent,
  type RawOpenTicket, type RawReminderTicket, type RawSolvedTicket, type RawStatusRow,
} from './getDailyOpsData'

function t(over: Partial<RawOpenTicket>): RawOpenTicket {
  return {
    id: 'x', ticketNumber: 'T-1', designPartner: 'P', issueTopic: null, status: 'IN_PROGRESS', urgency: 'LOW',
    receivedAt: new Date('2026-12-14T09:00:00Z'), createdAt: new Date('2026-12-14T09:00:00Z'),
    engineerId: 'e1', engineer: { name: 'Eve' }, ...over,
  }
}
const at = (s: string) => new Date(s)

describe('shapeAging', () => {
  // Mon 14 Dec 2026 is "now" at 10:00 Brussels; received dates are noon UTC on business days.
  const now = at('2026-12-14T09:00:00Z')
  const mk = (id: string, received: string, status = 'IN_PROGRESS') => t({ id, status, receivedAt: at(received), createdAt: at(received) })
  it('puts boundaries in the right bucket with custom edges (low 2, high 4)', () => {
    // ages: Mon14=0, Fri11=1, Thu10=2, Wed9=3, Tue8=4, Mon7=5
    const s = shapeAging([
      mk('a0', '2026-12-14T08:00:00Z'), mk('a1', '2026-12-11T12:00:00Z'), mk('a2', '2026-12-10T12:00:00Z'),
      mk('a3', '2026-12-09T12:00:00Z'), mk('a4', '2026-12-08T12:00:00Z'), mk('a5', '2026-12-07T12:00:00Z'),
    ], now, 2, 4)
    expect(s.buckets[0].ticketIds).toEqual(['a0', 'a1', 'a2'])
    expect(s.buckets[1].ticketIds).toEqual(['a3', 'a4'])
    expect(s.buckets[2].ticketIds).toEqual(['a5'])
    expect(s.buckets.map(b => b.label)).toEqual(['0–2 days', '3–4 days', 'More than 4 days'])
  })
  it('default labels, ignores ON_HOLD, lists the oldest bucket oldest first', () => {
    expect(agingLabels(1, 3)).toEqual(['0–1 day', '2–3 days', 'More than 3 days'])
    const s = shapeAging([
      mk('new', '2026-12-08T12:00:00Z'), mk('old', '2026-12-01T12:00:00Z', 'REOPENED'), mk('hold', '2026-11-01T12:00:00Z', 'ON_HOLD'),
    ], now, 1, 3)
    expect(s.total).toBe(2)
    expect(s.oldest.map(o => o.id)).toEqual(['old', 'new'])
  })
})

describe('shapeUrgent', () => {
  // Received Sat 12 Dec 2026 -> effective start Mon 14 Dec.
  const sat = at('2026-12-12T10:00:00Z')
  const tickets = [t({ id: 'u', urgency: 'HIGH', status: 'NOT_YET_STARTED', receivedAt: sat, createdAt: sat }), t({ id: 'low', urgency: 'LOW', status: 'NOT_YET_STARTED' })]
  it('is not overdue on Monday, overdue on Tuesday', () => {
    const mon = shapeUrgent(tickets, at('2026-12-14T14:00:00Z'))
    expect(mon.count).toBe(1)
    expect(mon.tickets[0].overdue).toBe(false)
    expect(mon.overdueCount).toBe(0)
    const tue = shapeUrgent(tickets, at('2026-12-15T09:00:00Z'))
    expect(tue.tickets[0].overdue).toBe(true)
    expect(tue.overdueCount).toBe(1)
  })
})

describe('shapeReminders', () => {
  const rt = (over: Partial<RawReminderTicket>): RawReminderTicket => ({
    ...t({ id: 'r', status: 'ON_HOLD' }), onHoldAt: at('2026-12-08T12:00:00Z'), onHoldReason: 'WAITING_PARTNER',
    lastReminderAt: null, updatedAt: at('2026-12-08T12:00:00Z'), ...over,
  })
  it('is due exactly at N business days, not before', () => {
    // on hold Tue 8 Dec; Fri 11 = 3 days (due), Thu 10 = 2 days (not due)
    expect(shapeReminders([rt({})], [], at('2026-12-11T09:00:00Z'), 3).count).toBe(1)
    expect(shapeReminders([rt({})], [], at('2026-12-10T09:00:00Z'), 3).count).toBe(0)
  })
  it('uses lastReminderAt when later than since', () => {
    const r = rt({ lastReminderAt: at('2026-12-10T12:00:00Z') })
    expect(shapeReminders([r], [], at('2026-12-11T09:00:00Z'), 3).count).toBe(0)
    const due = shapeReminders([r], [], at('2026-12-15T09:00:00Z'), 3)
    expect(due.count).toBe(1)
    expect(due.tickets[0].waitingDays).toBe(3)
    expect(due.tickets[0].lastReminderAt).toBe('2026-12-10T12:00:00.000Z')
  })
  it('falls back to history, then updatedAt; ignores other reasons', () => {
    const hist: RawStatusRow[] = [
      { ticketId: 'r', oldValue: 'IN_PROGRESS', newValue: 'ON_HOLD', createdAt: at('2026-12-01T12:00:00Z') },
      { ticketId: 'r', oldValue: 'IN_PROGRESS', newValue: 'ON_HOLD', createdAt: at('2026-12-08T12:00:00Z') },
    ]
    const s = shapeReminders([rt({ onHoldAt: null, updatedAt: at('2026-12-14T09:00:00Z') })], hist, at('2026-12-11T09:00:00Z'), 3)
    expect(s.tickets[0].onHoldSince).toBe('2026-12-08T12:00:00.000Z')
    expect(shapeReminders([rt({ onHoldAt: null })], [], at('2026-12-11T09:00:00Z'), 3).count).toBe(1)
    expect(shapeReminders([rt({ onHoldReason: 'OTHER' })], [], at('2026-12-11T09:00:00Z'), 3).count).toBe(0)
  })
})

describe('shapeReturned', () => {
  const now = at('2026-12-15T09:00:00Z')
  const row = (oldValue: string | null, newValue: string, createdAt: string, ticketId = 'a'): RawStatusRow => ({ ticketId, oldValue, newValue, createdAt: at(createdAt) })
  it('only when the latest status row is the return from L2', () => {
    const s = shapeReturned(
      [t({ id: 'a' }), t({ id: 'b' })],
      [
        row('IN_PROGRESS', 'ESCALATED_TO_L2', '2026-12-09T12:00:00Z'), row('ESCALATED_TO_L2', 'IN_PROGRESS', '2026-12-11T12:00:00Z'),
        row('ESCALATED_TO_L2', 'IN_PROGRESS', '2026-12-09T12:00:00Z', 'b'), row('IN_PROGRESS', 'ON_HOLD', '2026-12-10T12:00:00Z', 'b'),
      ],
      now, 1,
    )
    expect(s.tickets.map(x => x.id)).toEqual(['a'])
    expect(s.tickets[0].daysSince).toBe(2)
    expect(s.tickets[0].flagged).toBe(true)
  })
  it('flag needs days > threshold', () => {
    const s = shapeReturned([t({ id: 'a' })], [row('ESCALATED_TO_L2', 'IN_PROGRESS', '2026-12-14T12:00:00Z')], now, 1)
    expect(s.tickets[0].daysSince).toBe(1)
    expect(s.tickets[0].flagged).toBe(false)
  })
})

describe('shapeClosing', () => {
  const solved = (over: Partial<RawSolvedTicket>): RawSolvedTicket => ({
    id: 's', ticketNumber: 'T-9', designPartner: 'P', issueTopic: null, status: 'DONE',
    solvedAt: at('2026-12-23T11:00:00Z'), actualEnd: null, engineer: { name: 'Eve' }, ...over,
  })
  it('solved Wed 23 Dec, window 3 -> ends Tue 29 Dec (Christmas skipped)', () => {
    expect(shapeClosing([solved({})], at('2026-12-29T10:00:00Z'), 3).count).toBe(1)
    expect(shapeClosing([solved({})], at('2026-12-28T10:00:00Z'), 3).count).toBe(0)
    expect(shapeClosing([solved({})], at('2026-12-30T10:00:00Z'), 3).count).toBe(0)
  })
  it('falls back to actualEnd and ignores non-solved statuses', () => {
    const s = shapeClosing([solved({ solvedAt: null, actualEnd: at('2026-12-23T11:00:00Z') }), solved({ id: 'o', status: 'IN_PROGRESS' })], at('2026-12-29T10:00:00Z'), 3)
    expect(s.tickets.map(x => x.id)).toEqual(['s'])
  })
})
