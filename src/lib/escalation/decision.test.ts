import { describe, it, expect } from 'vitest'
import { jiraUrl } from '@/lib/jira-link'
import {
  APPROVE_JIRA_ERROR,
  adminVerdictError,
  approvalJira,
  assigneeError,
  contestError,
  contestRecipients,
  contestableRequest,
  descriptionWithJira,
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
      ok: true, action: 'SEND_BACK', verdict: 'NOT_VALID', note: 'Check the logs first.', assigneeId: null, solutionId: null, jiraLink: null,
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

describe('parseDecisionBody: Jira link', () => {
  const approve = { action: 'APPROVE', verdict: 'VALID', note: 'Needs L2 rights.' }
  it('keeps the Jira link, trimmed, only for APPROVE', () => {
    expect(parseDecisionBody({ ...approve, jiraLink: '  https://acme.atlassian.net/browse/L2-1 ' }))
      .toMatchObject({ ok: true, jiraLink: 'https://acme.atlassian.net/browse/L2-1' })
    expect(parseDecisionBody({ ...approve })).toMatchObject({ ok: true, jiraLink: null })
    expect(parseDecisionBody({ ...approve, jiraLink: 42 })).toMatchObject({ ok: true, jiraLink: null })
    expect(parseDecisionBody({ action: 'SEND_BACK', verdict: 'NOT_VALID', note: 'Check the logs first.', jiraLink: 'https://a.atlassian.net/x' }))
      .toMatchObject({ ok: true, jiraLink: null })
  })
})

describe('approvalJira', () => {
  const link = 'https://acme.atlassian.net/browse/L2-1'
  it('uses the link sent and adds it when the description lacks it', () => {
    expect(approvalJira(link, 'Printer broken')).toEqual({ link, addToDescription: true })
    expect(approvalJira(` see ${link}. `, null)).toEqual({ link, addToDescription: true })
  })
  it('does not add a link the description already holds', () => {
    expect(approvalJira(link, `Broken. Jira: ${link}`)).toEqual({ link, addToDescription: false })
  })
  it('falls back to the link in the description', () => {
    expect(approvalJira(null, `Jira: ${link}`)).toEqual({ link, addToDescription: false })
    expect(approvalJira('not a link', `Jira: ${link}`)).toEqual({ link, addToDescription: false })
  })
  it('is null when neither has a Jira link', () => {
    expect(approvalJira(null, 'Printer broken')).toBeNull()
    expect(approvalJira('https://example.com/x', null)).toBeNull()
    expect(approvalJira('', '')).toBeNull()
  })
  it('compares exact URLs: X-1 is not present when only X-12 is', () => {
    expect(approvalJira(link, `Jira: ${link}2`)).toEqual({ link, addToDescription: true })
  })
  it('a link that is not the first Jira link in the description is added', () => {
    const old = 'https://acme.atlassian.net/browse/L2-9'
    expect(approvalJira(link, `Jira: ${old}`)).toEqual({ link, addToDescription: true })
    expect(approvalJira(link, `Jira: ${old} and ${link}`)).toEqual({ link, addToDescription: true })
  })
  it('has the approval error copy', () => {
    expect(APPROVE_JIRA_ERROR).toBe('Add the Jira ticket link (atlassian.net) to approve L2.')
  })
})

describe('descriptionWithJira', () => {
  const link = 'https://acme.atlassian.net/browse/L2-1'
  it('puts the link on its own line after the description', () => {
    expect(descriptionWithJira('Printer broken', link)).toBe(`Printer broken\n\nJira: ${link}`)
    expect(descriptionWithJira('Printer broken\n\n', link)).toBe(`Printer broken\n\nJira: ${link}`)
  })
  it('leaves the description alone when the link is already its first Jira link', () => {
    expect(descriptionWithJira(`Broken. Jira: ${link}.`, link)).toBe(`Broken. Jira: ${link}.`)
  })
  it('replaces the first Jira link in place, so jiraUrl returns the new one', () => {
    const old = 'https://acme.atlassian.net/browse/L2-9'
    const out = descriptionWithJira(`Broken. Jira: ${old}. Also ${link}`, link)
    expect(out).toBe(`Broken. Jira: ${link}. Also ${link}`)
    expect(jiraUrl(out)).toBe(link)
  })
  it('does not take a longer look-alike for the link', () => {
    const out = descriptionWithJira(`Broken ${link}2`, link)
    expect(jiraUrl(out)).toBe(link)
  })
  it('is just the link when the description is empty', () => {
    expect(descriptionWithJira(null, link)).toBe(link)
    expect(descriptionWithJira('  ', link)).toBe(link)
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
  it('refuses the acting reviewer: they take it over instead', () => {
    expect(assigneeError({ id: 'rev', active: true, role: 'ENGINEER' }, ticket, 'rev')).toBe("Use 'Take it over' to work on it yourself.")
    expect(assigneeError({ id: 'e1', active: true, role: 'ENGINEER' }, ticket, 'rev')).toBeNull()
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
  const base = { state: 'SENT_BACK', decidedAt, contestedAt: null, reviewedAt: decidedAt }
  it('allows a decided request within the window', () => {
    expect(contestError(base, new Date('2026-12-14T09:00:00Z'), 5)).toBeNull()
  })
  it('refuses after the window, a second time, undecided or unreviewed requests', () => {
    expect(contestError(base, new Date('2026-12-15T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, contestedAt: new Date() }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, state: 'PENDING', decidedAt: null }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, state: 'WITHDRAWN' }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
    expect(contestError({ ...base, reviewedAt: null }, new Date('2026-12-08T09:00:00Z'), 5)).not.toBeNull()
  })
  it('starts the window at the reviewer verdict, not the approval (admin verdict on a fast-lane request)', () => {
    const approved = { state: 'APPROVED', decidedAt, contestedAt: null, reviewedAt: new Date('2026-12-21T10:00:00Z') }
    expect(contestError(approved, new Date('2026-12-22T09:00:00Z'), 5)).toBeNull()
    expect(contestError({ ...approved, reviewedAt: decidedAt }, new Date('2026-12-22T09:00:00Z'), 5)).not.toBeNull()
  })
})

describe('contestableRequest', () => {
  const now = new Date('2026-12-14T09:00:00Z')
  const at = (d: string) => new Date(`2026-12-${d}T09:00:00Z`)
  const req = (id: string, o: Partial<{ state: string; requestedById: string; reviewedAt: Date | null; contestedAt: Date | null }> = {}) =>
    ({ id, state: 'SENT_BACK', requestedById: 'eng', decidedAt: at('09'), reviewedAt: at('09'), contestedAt: null, ...o })
  it('offers the latest decided request of the viewer, even under a newer pending one', () => {
    const rows = [req('new', { state: 'PENDING', reviewedAt: null }), req('old')]
    expect(contestableRequest(rows, 'eng', now, 5)?.id).toBe('old')
  })
  it('only the most recent decided request counts', () => {
    const rows = [req('b', { contestedAt: at('10') }), req('a')]
    expect(contestableRequest(rows, 'eng', now, 5)).toBeNull()
  })
  it('nothing for someone else, outside the window, or without a reviewer verdict', () => {
    expect(contestableRequest([req('a')], 'other', now, 5)).toBeNull()
    expect(contestableRequest([req('a', { reviewedAt: at('01') })], 'eng', now, 5)).toBeNull()
    expect(contestableRequest([req('a', { reviewedAt: null })], 'eng', now, 5)).toBeNull()
  })
})

describe('settleError', () => {
  const open = { requestedById: 'eng', decidedById: 'rev', reviewedById: 'rev', contestedAt: new Date(), contestResolvedAt: null }
  const ticket = { engineerId: 'owner', coEngineerIds: ['co'] }
  it('lets another admin settle an open contest', () => {
    expect(settleError(open, { id: 'adm', role: 'ADMIN' }, ticket)).toBeNull()
  })
  it('403 for non-admins, the decider and the requester', () => {
    expect(settleError(open, { id: 'x', role: 'ENGINEER' }, ticket)).toEqual({ status: 403, error: expect.any(String) })
    expect(settleError(open, { id: 'rev', role: 'ADMIN' }, ticket)).toMatchObject({ status: 403 })
    expect(settleError(open, { id: 'eng', role: 'ADMIN' }, ticket)).toMatchObject({ status: 403 })
  })
  it('403 for the admin who gave the verdict on a request nobody decided', () => {
    const fastLane = { ...open, decidedById: null, reviewedById: 'adm2' }
    expect(settleError(fastLane, { id: 'adm2', role: 'ADMIN' }, ticket)).toMatchObject({ status: 403 })
    expect(settleError(fastLane, { id: 'adm', role: 'ADMIN' }, ticket)).toBeNull()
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
    expect(contestRecipients(['a', 'rev', 'eng', 'a', 'b'], ['rev', 'rev'], 'eng', ticket)).toEqual(['a', 'b'])
    expect(contestRecipients(['a'], [null, null], 'eng', ticket)).toEqual(['a'])
  })
  it('leaves out the author of the verdict', () => {
    expect(contestRecipients(['a', 'adm2'], [null, 'adm2'], 'eng', ticket)).toEqual(['a'])
  })
  it('leaves out admins who own or work on the ticket', () => {
    expect(contestRecipients(['a', 'owner', 'co'], ['rev'], 'eng', ticket)).toEqual(['a'])
  })
})
