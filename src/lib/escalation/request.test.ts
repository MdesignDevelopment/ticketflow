import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS } from '@/lib/dashboard-settings'
import {
  OVERRIDE_MIN_LENGTH,
  canSeeRequestPanel,
  canWithdrawRequest,
  chooseRoute,
  escalationSettingsSnap,
  l1SinceOf,
  needsWhatChanged,
  SELF_APPROVE_JIRA_ERROR,
  parseRequestBody,
  pickEvidence,
  selfApproves,
  sharesTopic,
  toScoredRequest,
  topicL1Rates,
} from './request'

describe('pickEvidence', () => {
  it('keeps known string fields, trimmed, and drops the rest', () => {
    expect(pickEvidence({ tried: '  restarted ', recordId: 'R-1', bogus: 'x', steps: 42 })).toEqual({ tried: 'restarted', recordId: 'R-1' })
  })
  it('keeps solutionLookedAt null and treats a blank one as null', () => {
    expect(pickEvidence({ tried: 'a', solutionLookedAt: null })).toEqual({ tried: 'a', solutionLookedAt: null })
    expect(pickEvidence({ tried: 'a', solutionLookedAt: '  ' })).toEqual({ tried: 'a', solutionLookedAt: null })
  })
  it('returns an empty tried for a non-object', () => {
    expect(pickEvidence('nope')).toEqual({ tried: '' })
    expect(pickEvidence(null)).toEqual({ tried: '' })
  })
})

describe('parseRequestBody', () => {
  it('rejects an unknown reason', () => {
    expect(parseRequestBody({ reason: 'WHATEVER', evidence: {} })).toEqual({ ok: false, error: 'Choose why the ticket needs L2.' })
    expect(parseRequestBody(null)).toEqual({ ok: false, error: 'Choose why the ticket needs L2.' })
  })
  it('parses reason, evidence, whatChanged and override', () => {
    expect(parseRequestBody({ reason: 'SYSTEM_BUG', evidence: { tried: 'x' }, whatChanged: ' more logs ', override: '' })).toEqual({
      ok: true,
      reason: 'SYSTEM_BUG',
      evidence: { tried: 'x' },
      whatChanged: 'more logs',
      override: null,
      jiraLink: null,
    })
  })
  it('ignores non-string whatChanged and override', () => {
    const r = parseRequestBody({ reason: 'OTHER', evidence: {}, whatChanged: 5, override: {} })
    expect(r).toMatchObject({ ok: true, whatChanged: null, override: null })
  })
  it('keeps an optional Jira link, trimmed', () => {
    expect(parseRequestBody({ reason: 'OTHER', evidence: {}, jiraLink: ' https://a.atlassian.net/browse/X-1 ' }))
      .toMatchObject({ ok: true, jiraLink: 'https://a.atlassian.net/browse/X-1' })
    expect(SELF_APPROVE_JIRA_ERROR).toBe('Add the Jira ticket link: nobody else can review this request, so it is approved straight away.')
  })
})

describe('topicL1Rates', () => {
  const rows = [
    { issueTopic: 'Login', status: 'DONE' },
    { issueTopic: 'Login, Export', status: 'DONE_BY_L2' },
    { issueTopic: 'Login', status: 'DONE' },
    { issueTopic: 'Export', status: 'DONE_BY_L2' },
    { issueTopic: null, status: 'DONE' },
  ]
  it('rates each topic as Done / (Done + Done by L2)', () => {
    expect(topicL1Rates(['Login', 'Export'], rows)).toEqual([
      { topic: 'Login', rate: 2 / 3 },
      { topic: 'Export', rate: 0 },
    ])
  })
  it('null when no closed ticket has the topic', () => {
    expect(topicL1Rates(['Billing'], rows)).toEqual([{ topic: 'Billing', rate: null }])
  })
  it('ignores other statuses', () => {
    expect(topicL1Rates(['Login'], [{ issueTopic: 'Login', status: 'IN_PROGRESS' }])).toEqual([{ topic: 'Login', rate: null }])
  })
  it('empty for no topics', () => {
    expect(topicL1Rates([], rows)).toEqual([])
  })
})

describe('sharesTopic', () => {
  it('matches whole topics only', () => {
    expect(sharesTopic(['Login'], 'Export, Login')).toBe(true)
    expect(sharesTopic(['Log'], 'Login')).toBe(false)
    expect(sharesTopic([], 'Login')).toBe(false)
    expect(sharesTopic(['Login'], null)).toBe(false)
  })
})

describe('l1SinceOf', () => {
  const c = new Date('2026-12-01T09:00:00Z')
  const r = new Date('2026-12-02T09:00:00Z')
  const a = new Date('2026-12-03T09:00:00Z')
  it('assignedAt, then receivedAt, then createdAt', () => {
    expect(l1SinceOf({ assignedAt: a, receivedAt: r, createdAt: c })).toBe(a)
    expect(l1SinceOf({ assignedAt: null, receivedAt: r, createdAt: c })).toBe(r)
    expect(l1SinceOf({ assignedAt: null, receivedAt: null, createdAt: c })).toBe(c)
  })
})

describe('toScoredRequest', () => {
  it('maps a row and orders entries by createdAt ascending', () => {
    const t1 = new Date('2026-12-01T10:00:00Z')
    const t2 = new Date('2026-12-02T10:00:00Z')
    const row = {
      id: 'r1',
      requestedById: 'u1',
      createdAt: new Date('2026-11-30T10:00:00Z'),
      selfApproved: false,
      state: 'APPROVED',
      contestedAt: null,
      verdicts: [
        { verdict: 'NOT_VALID', source: 'OUTCOME', weight: 0.5, createdAt: t2 },
        { verdict: 'VALID', source: 'REVIEWER', weight: 1, createdAt: t1 },
      ],
    }
    expect(toScoredRequest(row)).toEqual({
      requestId: 'r1',
      engineerId: 'u1',
      requestedAt: row.createdAt,
      selfApproved: false,
      state: 'APPROVED',
      contestedAt: null,
      entries: [
        { verdict: 'VALID', source: 'REVIEWER', weight: 1, createdAt: t1 },
        { verdict: 'NOT_VALID', source: 'OUTCOME', weight: 0.5, createdAt: t2 },
      ],
    })
  })
})

describe('escalationSettingsSnap', () => {
  it('keeps exactly the nine escalation settings', () => {
    const snap = escalationSettingsSnap(DEFAULT_SETTINGS)
    expect(Object.keys(snap).sort()).toEqual([
      'escContestDays', 'escDayEndHour', 'escDayStartHour', 'escEnforceRouting', 'escLateDays',
      'escMinL1Hours', 'escOverdueHours', 'escSampleRatePercent', 'escTopicL1Percent',
    ])
    expect(snap.escMinL1Hours).toBe(DEFAULT_SETTINGS.escMinL1Hours)
  })
})

describe('needsWhatChanged', () => {
  it('only when the latest request was sent back and whatChanged is blank', () => {
    expect(needsWhatChanged('SENT_BACK', null)).toBe(true)
    expect(needsWhatChanged('SENT_BACK', 'more logs')).toBe(false)
    expect(needsWhatChanged('WITHDRAWN', null)).toBe(false)
    expect(needsWhatChanged(null, null)).toBe(false)
  })
})

describe('chooseRoute', () => {
  const long = 'x'.repeat(OVERRIDE_MIN_LENGTH)
  it('phase 1 always reviews and ignores an override', () => {
    expect(chooseRoute(false, 'REWORK', null, true)).toEqual({ kind: 'route', route: 'REVIEW', overrideNote: null })
    expect(chooseRoute(false, 'FAST_LANE', long, true)).toEqual({ kind: 'route', route: 'REVIEW', overrideNote: null })
  })
  it('phase 2 takes the suggestion', () => {
    expect(chooseRoute(true, 'FAST_LANE', null, true)).toEqual({ kind: 'route', route: 'FAST_LANE', overrideNote: null })
    expect(chooseRoute(true, 'REVIEW', null, true)).toEqual({ kind: 'route', route: 'REVIEW', overrideNote: null })
  })
  it('phase 2 fast lane without a Jira link in the description goes to review', () => {
    expect(chooseRoute(true, 'FAST_LANE', null, false)).toEqual({ kind: 'route', route: 'REVIEW', overrideNote: null })
    expect(chooseRoute(true, 'REVIEW', null, false)).toEqual({ kind: 'route', route: 'REVIEW', overrideNote: null })
  })
  it('phase 2 rework without an override asks for rework', () => {
    expect(chooseRoute(true, 'REWORK', null, true)).toEqual({ kind: 'rework' })
  })
  it('phase 2 rework with a short override is refused', () => {
    expect(chooseRoute(true, 'REWORK', 'x'.repeat(OVERRIDE_MIN_LENGTH - 1), true)).toEqual({ kind: 'shortOverride' })
  })
  it('phase 2 rework with an override goes to review and keeps the note', () => {
    expect(chooseRoute(true, 'REWORK', long, true)).toEqual({ kind: 'route', route: 'REVIEW', overrideNote: long })
  })
})

describe('canWithdrawRequest', () => {
  const req = { requestedById: 'req' }
  const ticket = { engineerId: 'own' }
  it('requester, owner and admin can withdraw', () => {
    expect(canWithdrawRequest({ id: 'req', role: 'ENGINEER' }, req, ticket)).toBe(true)
    expect(canWithdrawRequest({ id: 'own', role: 'ENGINEER' }, req, ticket)).toBe(true)
    expect(canWithdrawRequest({ id: 'adm', role: 'ADMIN' }, req, ticket)).toBe(true)
  })
  it('anyone else cannot', () => {
    expect(canWithdrawRequest({ id: 'co', role: 'ENGINEER' }, req, ticket)).toBe(false)
    expect(canWithdrawRequest({ role: 'ENGINEER' }, req, ticket)).toBe(false)
  })
})

describe('selfApproves', () => {
  it('only an admin with nobody else to review approves their own request', () => {
    expect(selfApproves('REVIEW', 0, 'ADMIN')).toBe(true)
    expect(selfApproves('REVIEW', 0, 'ENGINEER')).toBe(false)
    expect(selfApproves('REVIEW', 2, 'ADMIN')).toBe(false)
    expect(selfApproves('FAST_LANE', 0, 'ADMIN')).toBe(false)
  })
})

describe('canSeeRequestPanel', () => {
  const ticket = { engineerId: 'own', coEngineerIds: ['co'] }
  it('requester, owner, co-engineers, admins and reviewers see the request', () => {
    expect(canSeeRequestPanel({ id: 'req', role: 'ENGINEER' }, false, 'req', ticket)).toBe(true)
    expect(canSeeRequestPanel({ id: 'own', role: 'ENGINEER' }, false, 'req', ticket)).toBe(true)
    expect(canSeeRequestPanel({ id: 'co', role: 'ENGINEER' }, false, 'req', ticket)).toBe(true)
    expect(canSeeRequestPanel({ id: 'adm', role: 'ADMIN' }, false, 'req', ticket)).toBe(true)
    expect(canSeeRequestPanel({ id: 'rev', role: 'ENGINEER' }, true, 'req', ticket)).toBe(true)
  })
  it('other engineers do not', () => {
    expect(canSeeRequestPanel({ id: 'x', role: 'ENGINEER' }, false, 'req', ticket)).toBe(false)
    expect(canSeeRequestPanel({ role: 'ENGINEER' }, false, 'req', ticket)).toBe(false)
  })
})
