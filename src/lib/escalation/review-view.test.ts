import { describe, expect, it } from 'vitest'
import { canDecide, canReview, escalationBellItem, evidenceLines, formatBusinessHours, mergeL2BellEntries, sortQueue, verdictOptions } from './review-view'

describe('sortQueue', () => {
  it('puts urgent requests first, then the oldest first', () => {
    const rows = [
      { id: 'a', urgent: false, createdAt: '2026-12-21T09:00:00Z' },
      { id: 'b', urgent: true, createdAt: '2026-12-22T09:00:00Z' },
      { id: 'c', urgent: false, createdAt: '2026-12-20T09:00:00Z' },
      { id: 'd', urgent: true, createdAt: new Date('2026-12-21T12:00:00Z') },
    ]
    expect(sortQueue(rows).map(r => r.id)).toEqual(['d', 'b', 'c', 'a'])
  })
  it('does not change the input', () => {
    const rows = [{ id: 'a', urgent: false, createdAt: '2026-12-22T09:00:00Z' }, { id: 'b', urgent: true, createdAt: '2026-12-22T09:00:00Z' }]
    sortQueue(rows)
    expect(rows.map(r => r.id)).toEqual(['a', 'b'])
  })
})

describe('canDecide', () => {
  const ticket = { engineerId: 'owner', coEngineerIds: ['co'] }
  it('lets a reviewer decide a request on a ticket they do not work on', () => {
    expect(canDecide('rev', 'req', ticket)).toBe(true)
  })
  it('refuses the requester, the owner and a co-engineer', () => {
    expect(canDecide('req', 'req', ticket)).toBe(false)
    expect(canDecide('owner', 'req', ticket)).toBe(false)
    expect(canDecide('co', 'req', ticket)).toBe(false)
  })
})

describe('escalationBellItem', () => {
  it('a new request reads "<name> requests L2"', () => {
    expect(escalationBellItem({ type: 'ESCALATION_REQUESTED', actorName: 'Ana', recipientIsRequester: false }))
      .toEqual({ kind: 'review', text: 'Ana requests L2' })
  })
  it('a decision tells the requester who decided', () => {
    expect(escalationBellItem({ type: 'ESCALATION_DECIDED', actorName: 'Bo', recipientIsRequester: true }))
      .toEqual({ kind: 'decided', text: 'Bo decided your L2 request' })
  })
  it('a contest tells an admin who contests', () => {
    expect(escalationBellItem({ type: 'ESCALATION_DECIDED', actorName: 'Ana', recipientIsRequester: false }))
      .toEqual({ kind: 'decided', text: 'Ana contests an L2 decision' })
  })
  it('names "Someone" when the actor is gone', () => {
    expect(escalationBellItem({ type: 'ESCALATION_REQUESTED', actorName: null, recipientIsRequester: false }).text)
      .toBe('Someone requests L2')
  })
})

describe('formatBusinessHours', () => {
  it('shows minutes under an hour, hours and minutes above', () => {
    expect(formatBusinessHours(0)).toBe('0 min')
    expect(formatBusinessHours(0.75)).toBe('45 min')
    expect(formatBusinessHours(2)).toBe('2 h')
    expect(formatBusinessHours(2.25)).toBe('2 h 15 min')
    expect(formatBusinessHours(3.999)).toBe('4 h')
  })
})

describe('verdictOptions', () => {
  it('limits the verdicts to the ones that fit the action', () => {
    expect(verdictOptions('APPROVE').map(o => o.value)).toEqual(['VALID', 'PARTLY_VALID'])
    expect(verdictOptions('SEND_BACK').map(o => o.label)).toEqual(['Partly valid', 'Not valid'])
  })
  it('offers every verdict without an action', () => {
    expect(verdictOptions(null).map(o => o.value)).toEqual(['VALID', 'VALID_WRONG_ROUTE', 'PARTLY_VALID', 'NOT_VALID'])
  })
})

describe('evidenceLines', () => {
  it('lists the filled fields in form order, the reason fields before what was tried', () => {
    expect(evidenceLines({ tried: 'Restarted', tool: ' ', toolNeed: 'Bulk edit', justification: 'x', unknown: 'y' }, 'NEEDS_L2_TOOLING'))
      .toEqual([{ label: 'What it must do', value: 'Bulk edit' }, { label: 'What was tried', value: 'Restarted' }])
  })
  it('copes with evidence that is not an object', () => {
    expect(evidenceLines(null, 'OTHER')).toEqual([])
  })
})

describe('mergeL2BellEntries', () => {
  const pendingOn = new Map([['t1', 'r1'], ['t2', 'r2']])
  it('collapses every unread notification of a pending request into one entry that marks them all', () => {
    expect(mergeL2BellEntries([{ id: 'n1', ticketId: 't1' }, { id: 'n2', ticketId: 't1' }], pendingOn, []))
      .toEqual([{ requestId: 'r1', ids: ['n1', 'n2'], keys: [], overdue: false }])
  })
  it('drops notifications whose ticket has no pending request', () => {
    expect(mergeL2BellEntries([{ id: 'n1', ticketId: 't9' }], pendingOn, [])).toEqual([])
  })
  it('an overdue request already listed takes the overdue wording and its key, not a second entry', () => {
    expect(mergeL2BellEntries([{ id: 'n1', ticketId: 't1' }], pendingOn, [{ requestId: 'r1', key: 'l2req:r1:1', read: false }]))
      .toEqual([{ requestId: 'r1', ids: ['n1'], keys: ['l2req:r1:1'], overdue: true }])
  })
  it('an overdue request with no notification is its own entry; a read one is gone', () => {
    expect(mergeL2BellEntries([], pendingOn, [
      { requestId: 'r2', key: 'l2req:r2:1', read: false },
      { requestId: 'r3', key: 'l2req:r3:1', read: true },
    ])).toEqual([{ requestId: 'r2', ids: [], keys: ['l2req:r2:1'], overdue: true }])
  })
  it('a read overdue key keeps the wording but is not marked again', () => {
    expect(mergeL2BellEntries([{ id: 'n1', ticketId: 't1' }], pendingOn, [{ requestId: 'r1', key: 'l2req:r1:1', read: true }]))
      .toEqual([{ requestId: 'r1', ids: ['n1'], keys: [], overdue: true }])
  })
})

describe('canReview', () => {
  it('lets active admins review, and active engineers only with the flag', () => {
    expect(canReview({ role: 'ADMIN', active: true, canReviewEscalations: false })).toBe(true)
    expect(canReview({ role: 'ENGINEER', active: true, canReviewEscalations: true })).toBe(true)
    expect(canReview({ role: 'ENGINEER', active: true, canReviewEscalations: false })).toBe(false)
  })
  it('never lets external users or inactive users review', () => {
    expect(canReview({ role: 'EXTERN', active: true, canReviewEscalations: true })).toBe(false)
    expect(canReview({ role: 'EXTERN_PLUS', active: true, canReviewEscalations: true })).toBe(false)
    expect(canReview({ role: 'ADMIN', active: false, canReviewEscalations: false })).toBe(false)
  })
})
