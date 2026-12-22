import { describe, it, expect } from 'vitest'
import {
  businessDaysInStatuses, groupRows, statusAt, statusAtInstant, statusIntervals, type StatusChange, type StatusRow,
} from './status-history'

const d = (s: string) => new Date(s)
const L2 = 'ESCALATED_TO_L2'
const ch = (createdAt: string, oldValue: string | null, newValue: string | null): StatusChange => ({ createdAt: d(createdAt), oldValue, newValue })
const row = (createdAt: string, oldValue: string | null, newValue: string | null, ticketId = 'a'): StatusRow => ({ ticketId, ...ch(createdAt, oldValue, newValue) })

// 2026-12-07 is a Monday; Brussels is UTC+1 in December.
describe('groupRows', () => {
  it('groups per ticket, oldest first', () => {
    const m = groupRows([row('2026-12-09T09:00:00Z', 'A', 'B'), row('2026-12-08T09:00:00Z', null, 'A'), row('2026-12-08T10:00:00Z', 'X', 'Y', 'b')])
    expect(m.get('a')!.map(r => r.newValue)).toEqual(['A', 'B'])
    expect(m.get('b')).toHaveLength(1)
  })
})

describe('statusAtInstant / statusAt', () => {
  const rows = [ch('2026-12-08T09:00:00Z', 'IN_PROGRESS', L2), ch('2026-12-10T09:00:00Z', L2, 'DONE_BY_L2')]
  const received = d('2026-12-07T09:00:00Z')
  it('reads the new value of the last change at or before T', () => {
    expect(statusAtInstant(received, null, 'DONE_BY_L2', rows, d('2026-12-09T00:00:00Z'))).toBe(L2)
    expect(statusAtInstant(received, null, 'DONE_BY_L2', rows, d('2026-12-10T09:00:00Z'))).toBe('DONE_BY_L2')
  })
  it('uses the old value of the first change when T is before every change', () => {
    expect(statusAtInstant(received, null, 'DONE_BY_L2', rows, d('2026-12-07T10:00:00Z'))).toBe('IN_PROGRESS')
  })
  it('is null before the ticket was received and after it was archived', () => {
    expect(statusAtInstant(received, null, 'X', [], d('2026-12-06T00:00:00Z'))).toBeNull()
    expect(statusAtInstant(received, d('2026-12-09T00:00:00Z'), 'X', [], d('2026-12-09T00:00:00Z'))).toBeNull()
  })
  it('statusAt falls back to createdAt when receivedAt is null', () => {
    const t = { status: 'IN_PROGRESS', receivedAt: null, createdAt: d('2026-12-09T09:00:00Z'), archivedAt: null }
    expect(statusAt(t, [], d('2026-12-08T00:00:00Z'))).toBeNull()
    expect(statusAt(t, [], d('2026-12-10T00:00:00Z'))).toBe('IN_PROGRESS')
  })
})

describe('statusIntervals', () => {
  const PAUSED = new Set(['ON_HOLD', L2])
  const received = d('2026-12-07T09:00:00Z')
  it('closes an interval when the ticket leaves the set', () => {
    const r = [ch('2026-12-08T09:00:00Z', 'IN_PROGRESS', 'ON_HOLD'), ch('2026-12-09T09:00:00Z', 'ON_HOLD', 'IN_PROGRESS')]
    expect(statusIntervals(r, PAUSED, received, d('2026-12-11T00:00:00Z'))).toEqual([{ enter: d('2026-12-08T09:00:00Z'), leave: d('2026-12-09T09:00:00Z') }])
  })
  it('keeps a move between two statuses of the set as one interval', () => {
    const r = [ch('2026-12-08T09:00:00Z', 'IN_PROGRESS', 'ON_HOLD'), ch('2026-12-09T09:00:00Z', 'ON_HOLD', L2), ch('2026-12-10T09:00:00Z', L2, 'IN_PROGRESS')]
    expect(statusIntervals(r, PAUSED, received, d('2026-12-11T00:00:00Z'))).toHaveLength(1)
  })
  it('ends an open interval at `until` and ignores later changes', () => {
    const r = [ch('2026-12-08T09:00:00Z', 'IN_PROGRESS', 'ON_HOLD'), ch('2026-12-12T09:00:00Z', 'ON_HOLD', 'DONE')]
    expect(statusIntervals(r, PAUSED, received, d('2026-12-10T00:00:00Z'))).toEqual([{ enter: d('2026-12-08T09:00:00Z'), leave: d('2026-12-10T00:00:00Z') }])
  })
  it('starts at received when the ticket was created in the set', () => {
    const r = [ch('2026-12-09T09:00:00Z', 'ON_HOLD', 'IN_PROGRESS')]
    expect(statusIntervals(r, PAUSED, received, d('2026-12-11T00:00:00Z'))).toEqual([{ enter: received, leave: d('2026-12-09T09:00:00Z') }])
  })
  it('counts business days in the set', () => {
    const r = [ch('2026-12-08T09:00:00Z', 'IN_PROGRESS', 'ON_HOLD'), ch('2026-12-10T09:00:00Z', 'ON_HOLD', 'IN_PROGRESS')]
    expect(businessDaysInStatuses(r, PAUSED, received, d('2026-12-11T00:00:00Z'))).toBe(2)
  })
})
