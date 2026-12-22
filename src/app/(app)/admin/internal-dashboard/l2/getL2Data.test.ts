import { describe, it, expect } from 'vitest'
import { weekOf, weeksEndingWith } from '@/lib/be-calendar'
import {
  ageBucket, averageOpen, averageReturned, buildL2Data, escalationSince, previousPeriod,
  weeklySeries, type RawL2Ticket,
} from './getL2Data'
import { groupRows, statusAt, type StatusRow } from '@/lib/status-history'

const L2 = 'ESCALATED_TO_L2'
const d = (s: string) => new Date(s)

function ticket(over: Partial<RawL2Ticket> = {}): RawL2Ticket {
  return {
    id: 'a', ticketNumber: 'T-1', designPartner: 'P', issueTopic: null, status: 'IN_PROGRESS', escalationReason: null,
    receivedAt: d('2026-06-01T09:00:00Z'), createdAt: d('2026-06-01T09:00:00Z'), archivedAt: null, ...over,
  }
}
const row = (createdAt: string, oldValue: string | null, newValue: string | null, ticketId = 'a'): StatusRow =>
  ({ ticketId, createdAt: d(createdAt), oldValue, newValue })

// 2026-12-07 is a Monday; Brussels is UTC+1.
describe('statusAt', () => {
  const rows = [row('2026-12-08T09:00:00Z', 'IN_PROGRESS', L2), row('2026-12-10T09:00:00Z', L2, 'DONE_BY_L2')]
  const t = ticket({ status: 'DONE_BY_L2' })
  it('takes the new value of the last row at or before T', () => {
    expect(statusAt(t, rows, d('2026-12-09T00:00:00Z'))).toBe(L2)
    expect(statusAt(t, rows, d('2026-12-10T09:00:00Z'))).toBe('DONE_BY_L2')
  })
  it('uses the old value of the first row when only rows after T exist', () => {
    expect(statusAt(t, rows, d('2026-12-01T00:00:00Z'))).toBe('IN_PROGRESS')
  })
  it('uses the current status when the ticket has no status rows', () => {
    expect(statusAt(ticket({ status: L2 }), [], d('2026-12-09T00:00:00Z'))).toBe(L2)
  })
  it('is null before the ticket was received', () => {
    expect(statusAt(ticket({ receivedAt: d('2026-12-09T09:00:00Z') }), [], d('2026-12-08T00:00:00Z'))).toBeNull()
  })
  it('is null once archived', () => {
    const a = ticket({ status: L2, archivedAt: d('2026-12-09T09:00:00Z') })
    expect(statusAt(a, [], d('2026-12-09T08:00:00Z'))).toBe(L2)
    expect(statusAt(a, [], d('2026-12-09T09:00:00Z'))).toBeNull()
  })
})

describe('weeklySeries', () => {
  const now = d('2026-12-17T10:00:00Z') // Thursday
  const weeks = weeksEndingWith(weekOf(now), 3) // 30 Nov, 7 Dec, 14 Dec
  const historyStart = d('2026-12-07T08:00:00Z')

  it('puts weekend events in the next week and marks earlier weeks unavailable', () => {
    const t = ticket({ status: 'IN_PROGRESS' })
    const rows = groupRows([
      row('2026-12-12T10:00:00Z', 'IN_PROGRESS', L2), // Saturday -> week of 14 Dec
      row('2026-12-16T09:00:00Z', L2, 'IN_PROGRESS'), // Wednesday, same week
    ])
    const s = weeklySeries([t], rows, weeks, now, historyStart)
    expect(s.map(w => w.available)).toEqual([false, true, true])
    expect(s[0].open).toBeNull()
    expect(s[1].escalated?.count).toBe(0) // not in the week of 7 Dec
    expect(s[1].open?.count).toBe(0) // Friday 11 Dec: still not escalated
    expect(s[2].escalated?.ticketIds).toEqual(['a'])
    expect(s[2].returned?.ticketIds).toEqual(['a'])
    expect(s[2].partial).toBe(true)
    expect(s[2].open?.count).toBe(0) // returned before now
  })

  it('counts open at the Friday cut-off and tickets created directly at L2', () => {
    const t1 = ticket({ id: 'a', status: L2 })
    const rows = groupRows([row('2026-12-09T09:00:00Z', 'IN_PROGRESS', L2)])
    const created = ticket({ id: 'b', status: L2, receivedAt: d('2026-12-15T09:00:00Z'), createdAt: d('2026-12-15T09:00:00Z') })
    const s = weeklySeries([t1, created], rows, weeks, now, historyStart)
    expect(s[1].open?.ticketIds).toEqual(['a'])
    expect(s[2].open?.count).toBe(2)
    expect(s[2].escalated?.ticketIds).toEqual(['b'])
    expect(s[1].escalated?.ticketIds).toEqual(['a'])
  })
})

describe('escalationSince and age', () => {
  const now = d('2026-12-15T10:00:00Z') // Tuesday
  const historyStart = d('2026-12-01T08:00:00Z')
  it('uses the latest escalation row', () => {
    const rows = [row('2026-12-03T09:00:00Z', 'X', L2), row('2026-12-04T09:00:00Z', L2, 'X'), row('2026-12-09T09:00:00Z', 'X', L2)]
    const s = escalationSince(ticket({ status: L2 }), rows, historyStart, now)
    expect(s).toEqual({ at: d('2026-12-09T09:00:00Z'), known: true })
  })
  it('uses received for a ticket created at L2', () => {
    const t = ticket({ status: L2, receivedAt: d('2026-12-08T09:00:00Z') })
    expect(escalationSince(t, [], historyStart, now)).toEqual({ at: d('2026-12-08T09:00:00Z'), known: true })
  })
  it('falls back to the history start as a lower bound when unknown', () => {
    const t = ticket({ status: L2 }) // received in June
    expect(escalationSince(t, [], historyStart, now)).toEqual({ at: historyStart, known: false })
  })
})

describe('ageBucket edges 5 / 20', () => {
  it.each([[4, 'short'], [5, 'mid'], [20, 'mid'], [21, 'long']] as const)('age %i -> %s', (age, key) => {
    expect(ageBucket(age, 5, 20)).toBe(key)
  })
})

describe('averages', () => {
  it('averages returns from the latest escalation before each and excludes returns without one', () => {
    const rows = groupRows([
      row('2026-12-07T09:00:00Z', 'X', L2), // Mon
      row('2026-12-11T09:00:00Z', L2, 'X'), // Fri -> 4 business days
      row('2026-12-14T09:00:00Z', L2, 'X', 'b'), // no escalation row for b -> excluded
      row('2026-12-08T09:00:00Z', 'X', L2, 'c'),
      row('2026-12-10T09:00:00Z', L2, 'X', 'c'), // 2 business days
    ])
    const r = averageReturned(rows, d('2026-12-01T00:00:00Z'), d('2026-12-15T00:00:00Z'))
    expect(r).toMatchObject({ average: 3, counted: 2, excluded: 1 })
    expect(r.ticketIds.sort()).toEqual(['a', 'b', 'c'])
    expect(averageReturned(rows, d('2026-11-01T00:00:00Z'), d('2026-11-30T00:00:00Z'))).toMatchObject({ average: null, counted: 0 })
  })
  it('averages open ages over known tickets only', () => {
    const r = averageOpen([{ id: 'a', ageDays: 4, known: true }, { id: 'b', ageDays: 7, known: true }, { id: 'c', ageDays: 30, known: false }])
    expect(r).toMatchObject({ average: 5.5, counted: 2, excluded: 1 })
    expect(r.ticketIds).toHaveLength(3)
  })
  it('previous period has the same length just before from', () => {
    expect(previousPeriod('2026-12-01', '2026-12-15')).toEqual({ prevFrom: '2026-11-16', prevTo: '2026-11-30' })
  })
})

describe('buildL2Data', () => {
  it('assembles buckets, breakdowns and the headline', () => {
    const now = d('2026-12-15T10:00:00Z')
    const tickets = [
      ticket({ id: 'a', ticketNumber: 'T-1', status: L2, escalationReason: 'SYSTEM_BUG', issueTopic: 'Billing, Access' }),
      ticket({ id: 'b', ticketNumber: 'T-2', status: L2, receivedAt: d('2026-12-14T09:00:00Z'), createdAt: d('2026-12-14T09:00:00Z') }),
    ]
    const rows = [row('2026-12-02T09:00:00Z', 'IN_PROGRESS', 'ON_HOLD', 'zz')]
    const out = buildL2Data({
      tickets, rows, historyStart: d('2026-12-01T08:00:00Z'), now, from: '2026-12-01', to: '2026-12-15',
      edges: { short: 5, long: 20 }, trendWeeks: 4,
    })
    expect(out.weeks).toHaveLength(4)
    expect(out.headline.open.current?.count).toBe(2)
    expect(out.age.unknownSince).toBe(1)
    expect(out.age.buckets.find(b => b.key === 'mid')?.count).toBe(1) // lower bound: 10 business days since 1 Dec
    expect(out.age.buckets.find(b => b.key === 'short')?.count).toBe(1)
    expect(out.age.oldest[0].id).toBe('a')
    expect(out.byReason.find(r => r.label === 'System bug')?.count).toBe(1)
    expect(out.byReason.find(r => r.label === 'Not set')?.count).toBe(1)
    expect(out.byTopic.map(t => t.label).sort()).toEqual(['Access', 'Billing', 'No topic'])
    expect(out.avgOpen).toMatchObject({ counted: 1, excluded: 1 })
  })
})

describe('bucketLabels', () => {
  it('uses weeks/month words with the default edges and numbers otherwise', async () => {
    const { bucketLabels } = await import('./getL2Data')
    expect(bucketLabels(5, 20)).toEqual({ short: 'Under 1 week', mid: '1–4 weeks', long: 'Over a month' })
    expect(bucketLabels(3, 15)).toEqual({ short: 'Under 3 business days', mid: '3–15 business days', long: 'Over 15 business days' })
  })
})
