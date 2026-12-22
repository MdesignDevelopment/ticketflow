import { describe, expect, it } from 'vitest'
import { awayError, awayLabel, engineerOption, isYmd, parsePeriod, periodOn, upcomingLabel } from './availability'

const today = '2026-12-22'

describe('parsePeriod', () => {
  it('accepts a valid period and trims the note', () => {
    expect(parsePeriod({ kind: 'LEAVE', start: '2026-12-24', end: '2027-01-03', note: '  Holidays ' }, today, []))
      .toEqual({ ok: true, kind: 'LEAVE', start: '2026-12-24', end: '2027-01-03', note: 'Holidays' })
  })
  it('accepts a single day and a period that started in the past but is still running', () => {
    expect(parsePeriod({ kind: 'PROJECT', start: today, end: today }, today, []).ok).toBe(true)
    expect(parsePeriod({ kind: 'PROJECT', start: '2026-12-01', end: today }, today, []).ok).toBe(true)
  })
  it('rejects a missing kind, bad dates, reversed and finished periods', () => {
    expect(parsePeriod({ start: today, end: today }, today, []).ok).toBe(false)
    expect(parsePeriod({ kind: 'LEAVE', start: '2026-02-30', end: '2026-03-01' }, today, []).ok).toBe(false)
    expect(parsePeriod({ kind: 'LEAVE', start: '2027-01-05', end: '2027-01-03' }, today, []).ok).toBe(false)
    expect(parsePeriod({ kind: 'LEAVE', start: '2026-12-01', end: '2026-12-21' }, today, []).ok).toBe(false)
  })
  it('rejects a period longer than a year and an over-long note', () => {
    expect(parsePeriod({ kind: 'PROJECT', start: '2027-01-01', end: '2028-01-02' }, today, []).ok).toBe(false)
    expect(parsePeriod({ kind: 'PROJECT', start: today, end: today, note: 'x'.repeat(201) }, today, []).ok).toBe(false)
  })
  it('rejects an overlap with an existing period, touching ends included', () => {
    const existing = [{ kind: 'LEAVE' as const, start: '2027-01-01', end: '2027-01-10' }]
    expect(parsePeriod({ kind: 'PROJECT', start: '2027-01-10', end: '2027-01-12' }, today, existing).ok).toBe(false)
    expect(parsePeriod({ kind: 'PROJECT', start: '2027-01-11', end: '2027-01-12' }, today, existing).ok).toBe(true)
  })
})

describe('periodOn', () => {
  const periods = [{ kind: 'LEAVE' as const, start: '2026-12-24', end: '2027-01-03' }]
  it('includes both ends', () => {
    expect(periodOn(periods, '2026-12-23')).toBeNull()
    expect(periodOn(periods, '2026-12-24')).not.toBeNull()
    expect(periodOn(periods, '2027-01-03')).not.toBeNull()
    expect(periodOn(periods, '2027-01-04')).toBeNull()
  })
})

describe('labels and options', () => {
  it('words the reason', () => {
    expect(awayLabel({ kind: 'LEAVE', end: '2027-01-03' })).toBe('On leave until 3 Jan 2027')
    expect(upcomingLabel({ kind: 'PROJECT', start: '2026-12-24' })).toBe('On a project from 24 Dec 2026')
    expect(awayError('Sam', { kind: 'PROJECT', end: '2027-01-03' })).toBe("Sam is on a project until 3 Jan 2027 and can't be assigned tickets.")
  })
  it('disables an away engineer unless they already hold the value', () => {
    const e = { id: 'u1', name: 'Sam', away: 'On leave until 3 Jan 2027' }
    expect(engineerOption(e)).toEqual({ value: 'u1', label: 'Sam · On leave until 3 Jan 2027', disabled: true })
    expect(engineerOption(e, ['u1']).disabled).toBeUndefined()
    expect(engineerOption({ id: 'u2', name: 'Kim', away: null }).disabled).toBeUndefined()
  })
  it('checks days', () => {
    expect(isYmd('2026-12-22')).toBe(true)
    expect(isYmd('2026-13-01')).toBe(false)
    expect(isYmd(20261222)).toBe(false)
  })
})
