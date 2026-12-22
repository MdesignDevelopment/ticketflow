import { describe, expect, it } from 'vitest'
import { ageText, buildBands, clearPhrases } from './bands'
import type { DailyOpsSettings, QueueTicket } from './types'

const S: DailyOpsSettings = { agingEdgeLow: 1, agingEdgeHigh: 3, reminderAfterDays: 3, reopenWindowDays: 3, l2ReturnedUnansweredDays: 1 }
const q = (id: string, rank: number, over: Partial<QueueTicket> = {}): QueueTicket => ({
  id, ticketNumber: `#${id}`, partner: 'P', topic: null, owner: 'O', ownerId: 'o', status: 'NOT_YET_STARTED',
  receivedAt: '2026-12-14T08:00:00.000Z', ageDays: 1, waitingHours: 30, reasons: ['notStarted'], rank,
  urgentOverdue: false, reminder: null, returned: null, ...over,
})

describe('buildBands', () => {
  it('puts each ticket in the band of its best rank, most severe band first, and skips empty bands', () => {
    const bands = buildBands([q('a', 0, { urgentOverdue: true }), q('b', 1), q('c', 3), q('d', 6)], S)
    expect(bands.map(b => [b.key, b.tickets.map(t => t.id)])).toEqual([['urgent', ['a', 'b']], ['late', ['c']], ['waiting', ['d']]])
    expect(bands[0].pill.label).toBe('Overdue')
    expect(bands[1].title).toBe('Over 3 business days')
    expect(bands[2].density).toBe('compact')
  })
  it('labels an urgent band with only today tickets "Today"', () => {
    expect(buildBands([q('b', 1)], S)[0].pill).toMatchObject({ tone: 'warning', label: 'Today' })
  })
  it('states thresholds from the settings', () => {
    const s = { ...S, reminderAfterDays: 1, agingEdgeHigh: 5 }
    expect(buildBands([q('r', 4)], s)[0].rule).toBe('No reminder for 1 business day or more')
    expect(buildBands([q('w', 6)], s)[0].title).toBe('Not started, up to 5 business days')
  })
})

describe('ageText', () => {
  it('shows hours under one business day and full words for screen readers', () => {
    expect(ageText({ ageDays: 0, waitingHours: 5 })).toEqual({ short: '5 h', full: '5 hours' })
    expect(ageText({ ageDays: 1, waitingHours: 30 })).toEqual({ short: '1 d', full: '1 business day' })
  })
})

describe('clearPhrases', () => {
  it('lists only empty categories, first capitalised', () => {
    expect(clearPhrases({ notStarted: 15, urgent: 3, old: 4, reminder: 0, returned: 0, closing: 5 }, S))
      .toEqual(['No reminder due', 'no L2 return to answer'])
    expect(clearPhrases({ notStarted: 0, urgent: 0, old: 1, reminder: 2, returned: 1, closing: 0 }, S))
      .toEqual(['Inbox empty', 'no urgent ticket waiting', 'no reopen window closes tonight'])
  })
})
