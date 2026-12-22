import { describe, it, expect } from 'vitest'
import { ruleReceivedAt, ruleAssignedAt, ruleSolvedAt } from './backfill-rules'

const d = (s: string) => new Date(s)

describe('ruleReceivedAt', () => {
  it('same Brussels day -> createdAt', () => {
    const r = ruleReceivedAt({ createdAt: d('2026-03-04T09:30:00Z'), startDate: d('2026-03-04T00:00:00Z'), receivedAt: null })
    expect(r.rule).toBe('created-same-day')
    expect(r.value).toEqual(d('2026-03-04T09:30:00Z'))
  })
  it('imported ticket -> Brussels midnight of startDate', () => {
    const r = ruleReceivedAt({ createdAt: d('2026-06-20T10:00:00Z'), startDate: d('2025-03-04T00:00:00Z'), receivedAt: null })
    expect(r.rule).toBe('start-date-midnight')
    expect(r.value?.toISOString()).toBe('2025-03-03T23:00:00.000Z')
  })
  it('startDate stored as Brussels midnight (22:00Z) is the same day', () => {
    const r = ruleReceivedAt({ createdAt: d('2026-07-10T07:00:00Z'), startDate: d('2026-07-09T22:00:00Z'), receivedAt: null })
    expect(r.rule).toBe('created-same-day')
    expect(r.value).toEqual(d('2026-07-10T07:00:00Z'))
  })
  it('already set is unchanged', () => {
    const existing = d('2026-01-01T00:00:00Z')
    const r = ruleReceivedAt({ createdAt: d('2026-03-04T09:30:00Z'), startDate: d('2026-03-04T00:00:00Z'), receivedAt: existing })
    expect(r).toEqual({ value: existing, rule: 'already-set' })
  })
})

describe('ruleAssignedAt', () => {
  const same = { createdAt: d('2026-06-16T08:00:00Z'), startDate: d('2026-06-16T00:00:00Z'), engineerId: 'e2', assignedAt: null }
  const imported = { createdAt: d('2026-06-20T10:00:00Z'), startDate: d('2025-03-04T00:00:00Z'), engineerId: 'e2', assignedAt: null }
  it('latest matching row wins', () => {
    const r = ruleAssignedAt(same, [
      { newValue: 'e2', createdAt: d('2026-06-17T08:00:00Z') },
      { newValue: 'e1', createdAt: d('2026-06-18T08:00:00Z') },
      { newValue: 'e2', createdAt: d('2026-06-19T08:00:00Z') },
    ])
    expect(r.rule).toBe('engineer-history')
    expect(r.value).toEqual(d('2026-06-19T08:00:00Z'))
  })
  it('rows but none match -> null mismatch', () => {
    const r = ruleAssignedAt(same, [{ newValue: 'e9', createdAt: d('2026-06-17T08:00:00Z') }])
    expect(r).toEqual({ value: null, rule: 'engineer-history-mismatch' })
  })
  it('no rows + same day -> createdAt', () => {
    const r = ruleAssignedAt(same, [])
    expect(r).toEqual({ value: same.createdAt, rule: 'assigned-at-creation' })
  })
  it('no rows + imported -> null', () => {
    expect(ruleAssignedAt(imported, [])).toEqual({ value: null, rule: 'not-recorded' })
  })
})

describe('ruleSolvedAt', () => {
  it('DONE with two DONE rows -> latest', () => {
    const r = ruleSolvedAt({ status: 'DONE', solvedAt: null }, [
      { newValue: 'DONE', createdAt: d('2026-06-17T08:00:00Z') },
      { newValue: 'REOPENED', createdAt: d('2026-06-18T08:00:00Z') },
      { newValue: 'DONE', createdAt: d('2026-06-19T08:00:00Z') },
    ])
    expect(r).toEqual({ value: d('2026-06-19T08:00:00Z'), rule: 'status-history' })
  })
  it('DONE with no row -> not-recorded', () => {
    expect(ruleSolvedAt({ status: 'DONE', solvedAt: null }, [])).toEqual({ value: null, rule: 'not-recorded' })
  })
  it('IN_PROGRESS -> not-applicable', () => {
    expect(ruleSolvedAt({ status: 'IN_PROGRESS', solvedAt: null }, [])).toEqual({ value: null, rule: 'not-applicable' })
  })
})
