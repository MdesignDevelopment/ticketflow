import { describe, it, expect } from 'vitest'
import {
  adminVerdictError,
  assigneeError,
  contestError,
  contestRecipients,
  parseContestBody,
  parseDecisionBody,
  parseVerdictBody,
  settleError,
  verdictError,
} from './decision'

describe('parseDecisionBody', () => {
  const ok = { action: 'SEND_BACK', verdict: 'NOT_VALID', note: 'Check the logs first.' }

  it('accepts a valid body and trims the note', () => {
    expect(parseDecisionBody({ ...ok, note: '  Check the logs first.  ' })).toEqual({
      ok: true, action: 'SEND_BACK', verdict: 'NOT_VALID', note: 'Check the logs first.', assigneeId: null, solutionId: null,
    })
  })
  it('rejects an unknown action or verdict', () => {
    expect(parseDecisionBody({ ...ok, action: 'ESCALATE' }).ok).toBe(false)
    expect(parseDecisionBody({ ...ok, verdict: 'MAYBE' }).ok).toBe(false)
    expect(parseDecisionBody(null).ok).toBe(false)
  })
  it('rejects a verdict the action does not allow', () => {
    expect(parseDecisionBody({ ...ok, action: 'APPROVE', verdict: 'NOT_VALID' })).toEqual({
      ok: false, error: 'This verdict does not fit that decision.',
    })
    expect(parseDecisionBody({ ...ok, action: 'SEND_BACK', verdict: 'VALID' }).ok).toBe(false)
    expect(parseDecisionBody({ ...ok, action: 'ASSIGN', verdict: 'VALID', assigneeId: 'u1' }).ok).toBe(false)
  })
  it('needs a note of at least 5 characters', () => {
    expect(parseDecisionBody({ ...ok, note: ' abcd ' }).ok).toBe(false)
    expect(parseDecisionBody({ ...ok, note: 'abcde' }).ok).toBe(true)
    expect(parseDecisionBody({ ...ok, note: 42 }).ok).toBe(false)
  })
  it('ASSIGN needs an assignee; other actions drop it', () => {
    expect(parseDecisionBody({ ...ok, action: 'ASSIGN', verdict: 'NOT_VALID' }).ok).toBe(false)
    const assign = parseDecisionBody({ ...ok, action: 'ASSIGN', verdict: 'NOT_VALID', assigneeId: 'u1' })
    expect(assign).toMatchObject({ ok: true, assigneeId: 'u1' })
    expect(parseDecisionBody({ ...ok, assigneeId: 'u1' })).toMatchObject({ ok: true, assigneeId: null })
  })
  it('keeps solutionId only for SOLVE and SEND_BACK', () => {
    expect(parseDecisionBody({ ...ok, action: 'SOLVE', verdict: 'VALID', solutionId: 's1' })).toMatchObject({ solutionId: 's1' })
    expect(parseDecisionBody({ ...ok, action: 'SEND_BACK', verdict: 'NOT_VALID', solutionId: 's1' })).toMatchObject({ solutionId: 's1' })
    expect(parseDecisionBody({ ...ok, action: 'APPROVE', verdict: 'VALID', solutionId: 's1' })).toMatchObject({ solutionId: null })
    expect(parseDecisionBody({ ...ok, action: 'ASSIGN', verdict: 'NOT_VALID', assigneeId: 'u1', solutionId: 's1' })).toMatchObject({ solutionId: null })
  })
})

describe('assigneeError', () => {
  const ticket = { engineerId: 'owner', coEngineerIds: ['co'] }
  it('accepts an active engineer not on the ticket', () => {
    expect(assigneeError({ id: 'e1', active: true, role: 'ENGINEER' }, ticket)).toBeNull()
  })
  it('rejects missing, inactive, non-engineer, owner and co-engineer', () => {
    expect(assigneeError(null, ticket)).not.toBeNull()
    expect(assigneeError({ id: 'e1', active: false, role: 'ENGINEER' }, ticket)).not.toBeNull()
    expect(assigneeError({ id: 'e1', active: true, role: 'ADMIN' }, ticket)).not.toBeNull()
    expect(assigneeError({ id: 'owner', active: true, role: 'ENGINEER' }, ticket)).not.toBeNull()
    expect(assigneeError({ id: 'co', active: true, role: 'ENGINEER' }, ticket)).not.toBeNull()
  })
})

describe('parseVerdictBody', () => {
  it('accepts any verdict with a note', () => {
    expect(parseVerdictBody({ verdict: 'VALID_WRONG_ROUTE', note: ' Fine call. ' })).toEqual({
      ok: true, verdict: 'VALID_WRONG_ROUTE', note: 'Fine call.',
    })
  })
  it('rejects a bad verdict or a short note', () => {
    expect(parseVerdictBody({ verdict: 'NOPE', note: 'Fine call.' }).ok).toBe(false)
    expect(parseVerdictBody({ verdict: 'VALID', note: 'ok' }).ok).toBe(false)
  })
})

describe('verdictError (admin verdict on an approved request)', () => {
  const base = { state: 'APPROVED', sampled: true, needsAdminVerdict: false, hasReviewerVerdict: false }
  it('allows a sampled or flagged approved request without a reviewer verdict', () => {
    expect(verdictError(base)).toBeNull()
    expect(verdictError({ ...base, sampled: false, needsAdminVerdict: true })).toBeNull()
  })
  it('refuses otherwise', () => {
    expect(verdictError({ ...base, state: 'PENDING' })).not.toBeNull()
    expect(verdictError({ ...base, sampled: false })).not.toBeNull()
    expect(verdictError({ ...base, hasReviewerVerdict: true })).not.toBeNull()
  })
})

describe('parseContestBody', () => {
  it('needs a note of at least 10 characters', () => {
    expect(parseContestBody({ note: 'too short' }).ok).toBe(false)
    expect(parseContestBody({ note: '  I did check the logs.  ' })).toEqual({ ok: true, note: 'I did check the logs.' })
  })
})

describe('contestError', () => {
  const decidedAt = new Date('2026-12-07T09:00:00Z') // Mon
  const base = { state: 'SENT_BACK', decidedAt, contestedAt: null, hasReviewerVerdict: true }
  it('allows a decided request within the window', () => {
    expect(contestError(base, new Date('2026-12-14T09:00:00Z'), 5)).toBeNull()
  })
  it('refuses after the window, a second time, undecided or unreviewed requests', () => {
    expect(contestError(base, new Date('2026-12-15T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, contestedAt: new Date() }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, state: 'PENDING', decidedAt: null }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, state: 'WITHDRAWN' }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, hasReviewerVerdict: false }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
  })
})

describe('settleError', () => {
  const open = { requestedById: 'eng', decidedById: 'rev', contestedAt: new Date(), contestResolvedAt: null }
  const ticket = { engineerId: 'owner', coEngineerIds: ['co'] }
  it('lets another admin settle an open contest', () => {
    expect(settleError(open, { id: 'adm', role: 'ADMIN' }, ticket)).toBeNull()
  })
  it('403 for non-admins, the decider and the requester', () => {
    expect(settleError(open, { id: 'x', role: 'ENGINEER' }, ticket)).toEqual({ status: 403, error: expect.any(String) })
    expect(settleError(open, { id: 'rev', role: 'ADMIN' }, ticket)).toMatchObject({ status: 403 })
    expect(settleError(open, { id: 'eng', role: 'ADMIN' }, ticket)).toMatchObject({ status: 403 })
  })
  it('403 for an admin who owns or works on the ticket', () => {
    expect(settleError(open, { id: 'owner', role: 'ADMIN' }, ticket)).toMatchObject({ status: 403 })
    expect(settleError(open, { id: 'co', role: 'ADMIN' }, ticket)).toMatchObject({ status: 403 })
  })
  it('409 without an open contest', () => {
    expect(settleError({ ...open, contestedAt: null }, { id: 'adm', role: 'ADMIN' }, ticket)).toMatchObject({ status: 409 })
    expect(settleError({ ...open, contestResolvedAt: new Date() }, { id: 'adm', role: 'ADMIN' }, ticket)).toMatchObject({ status: 409 })
  })
})

describe('adminVerdictError', () => {
  const ticket = { engineerId: 'owner', coEngineerIds: ['co'] }
  it('lets an admin off the ticket give the verdict', () => {
    expect(adminVerdictError({ id: 'adm', role: 'ADMIN' }, 'eng', ticket)).toBeNull()
  })
  it('refuses non-admins, the requester, the owner and co-engineers', () => {
    expect(adminVerdictError({ id: 'x', role: 'ENGINEER' }, 'eng', ticket)).not.toBeNull()
    expect(adminVerdictError({ id: 'eng', role: 'ADMIN' }, 'eng', ticket)).not.toBeNull()
    expect(adminVerdictError({ id: 'owner', role: 'ADMIN' }, 'eng', ticket)).not.toBeNull()
    expect(adminVerdictError({ id: 'co', role: 'ADMIN' }, 'eng', ticket)).not.toBeNull()
  })
})

describe('contestRecipients', () => {
  const ticket = { engineerId: 'owner', coEngineerIds: ['co'] }
  it('admins minus the decider and the requester, distinct', () => {
    expect(contestRecipients(['a', 'rev', 'eng', 'a', 'b'], 'rev', 'eng', ticket)).toEqual(['a', 'b'])
    expect(contestRecipients(['a'], null, 'eng', ticket)).toEqual(['a'])
  })
  it('leaves out admins who own or work on the ticket', () => {
    expect(contestRecipients(['a', 'owner', 'co'], 'rev', 'eng', ticket)).toEqual(['a'])
  })
})
