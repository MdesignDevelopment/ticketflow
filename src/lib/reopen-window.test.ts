import { describe, it, expect } from 'vitest'
import { canReopen, reopenWindowEnd } from './reopen-window'

// Wed 23 Dec 2026 10:00 Brussels (UTC+1)
const solvedAt = new Date('2026-12-23T09:00:00Z')
// Tue 29 Dec 2026 23:59:59.999 Brussels = 22:59:59.999 UTC
const END = new Date('2026-12-29T22:59:59.999Z')

describe('reopenWindowEnd', () => {
  it('skips the 25 Dec holiday and the weekend', () => {
    // Thu 24, Mon 28, Tue 29
    expect(reopenWindowEnd({ solvedAt, actualEnd: null }, 3)?.toISOString()).toBe(END.toISOString())
  })

  it('falls back to actualEnd when solvedAt is null', () => {
    const actualEnd = new Date('2026-12-23T00:00:00Z')
    expect(reopenWindowEnd({ solvedAt: null, actualEnd }, 3)?.toISOString()).toBe(END.toISOString())
  })

  it('is null without a solved day', () => {
    expect(reopenWindowEnd({ solvedAt: null, actualEnd: null }, 3)).toBeNull()
  })
})

describe('canReopen', () => {
  const base = { status: 'DONE', solvedAt, actualEnd: null }

  it('is open until the end of the window', () => {
    const r = canReopen(base, new Date('2026-12-29T22:59:59.000Z'), 3)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.until.toISOString()).toBe(END.toISOString())
  })

  it('works for DONE_BY_L2', () => {
    expect(canReopen({ ...base, status: 'DONE_BY_L2' }, new Date('2026-12-24T10:00:00Z'), 3).ok).toBe(true)
  })

  it('refuses a ticket that is not solved', () => {
    expect(canReopen({ ...base, status: 'IN_PROGRESS' }, new Date('2026-12-24T10:00:00Z'), 3)).toEqual({ ok: false, reason: 'not-solved' })
  })

  it('refuses after the window ended', () => {
    const r = canReopen(base, new Date('2026-12-30T08:00:00Z'), 3)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.reason).toBe('window-ended')
      expect(r.endedOn?.toISOString()).toBe(END.toISOString())
    }
  })

  it('refuses a solved ticket without any solved day', () => {
    expect(canReopen({ status: 'DONE', solvedAt: null, actualEnd: null }, new Date(), 3)).toEqual({ ok: false, reason: 'no-solved-date' })
  })
})
