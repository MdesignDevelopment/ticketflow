import { describe, it, expect } from 'vitest'
import { credibilityOf, teamRate, type ScoredRequest } from './credibility'
import { asOf, credibilityOverTime, explainRequest, lastMonthEnds } from './history'

function req(id: string, at: string, verdict = 'VALID'): ScoredRequest {
  const d = new Date(at)
  return {
    requestId: id, engineerId: 'e', requestedAt: d, selfApproved: false, state: 'APPROVED', contestedAt: null,
    entries: [{ verdict, source: 'REVIEWER', weight: 1, createdAt: d }],
  }
}

describe('credibilityOverTime', () => {
  const oct = ['2026-10-05', '2026-10-12', '2026-10-20'].map((d, i) => req(`o${i}`, `${d}T10:00:00Z`))
  const nov = ['2026-11-02', '2026-11-05', '2026-11-10', '2026-11-18', '2026-11-25'].map((d, i) => req(`n${i}`, `${d}T10:00:00Z`))
  const all = [...oct, ...nov]
  const octEnd = new Date('2026-10-31T22:59:59.999Z')
  const novEnd = new Date('2026-11-30T22:59:59.999Z')

  it('is null for a month without enough data and equals credibilityOf once there is', () => {
    const pts = credibilityOverTime(all, all, [octEnd, novEnd])
    expect(pts[0]).toMatchObject({ month: 'Oct 2026', score: null })
    const expected = credibilityOf(all, teamRate(all, novEnd), novEnd)
    expect(expected.band).not.toBe('notEnough')
    expect(pts[1]).toEqual({ month: 'Nov 2026', score: expected.score, confidence: expected.confidence })
  })

  it('uses only requests created up to the month end', () => {
    const pts = credibilityOverTime(all, all, [octEnd])
    const only = credibilityOf(oct, teamRate(oct, octEnd), octEnd)
    expect(pts[0].confidence).toBe(only.confidence)
    expect(pts[0].score).toBeNull()
  })
})

describe('as of the month end', () => {
  it('ignores verdicts and contests that arrived after the month end', () => {
    const octEnd = new Date('2026-10-31T22:59:59.999Z')
    const late = ['01', '05', '10', '15', '20', '25'].map(d => ({
      ...req(`l${d}`, `2026-10-${d}T10:00:00Z`),
      contestedAt: new Date('2026-11-19T10:00:00Z'),
      entries: [{ verdict: 'NOT_VALID', source: 'REVIEWER', weight: 1, createdAt: new Date('2026-11-20T10:00:00Z') }],
    }))
    expect(credibilityOverTime(late, late, [octEnd])[0]).toMatchObject({ score: null, confidence: 0 })
  })
  it('asOf cuts entries and unsets a later contest', () => {
    const end = new Date('2026-10-31T22:59:59.999Z')
    const r = { ...req('x', '2026-10-05T10:00:00Z'), contestedAt: new Date('2026-11-02T10:00:00Z') }
    r.entries.push({ verdict: 'VALID', source: 'CONTEST', weight: 1, createdAt: new Date('2026-11-03T10:00:00Z') })
    const a = asOf(r, end)
    expect(a.entries).toHaveLength(1)
    expect(a.contestedAt).toBeNull()
  })
})

describe('lastMonthEnds', () => {
  it('gives 12 Brussels month ends, oldest first, ending with the current month', () => {
    const ends = lastMonthEnds(new Date('2026-12-22T10:00:00Z'))
    expect(ends).toHaveLength(12)
    expect(ends[11].toISOString()).toBe('2026-12-31T22:59:59.999Z')
    expect(ends[0].toISOString()).toBe('2026-01-31T22:59:59.999Z')
    expect(ends[5].toISOString()).toBe('2026-06-30T21:59:59.999Z')
  })
})

describe('explainRequest', () => {
  const at = (h: number) => new Date(`2026-11-0${h}T10:00:00Z`)
  const base = (over: Partial<ScoredRequest>): ScoredRequest => ({
    requestId: 'r', engineerId: 'e', requestedAt: at(1), selfApproved: false, state: 'APPROVED', contestedAt: null,
    entries: [{ verdict: 'NOT_VALID', source: 'REVIEWER', weight: 1, createdAt: at(2) }], ...over,
  })
  it('reports the verdict in force and its source', () => {
    expect(explainRequest(base({}))).toEqual({ verdict: 'NOT_VALID', source: 'REVIEWER', contest: 'none' })
  })
  it('has no verdict while a contest is open', () => {
    expect(explainRequest(base({ contestedAt: at(3) }))).toEqual({ verdict: null, source: null, contest: 'open' })
  })
  it('tells a changed contest from a kept one', () => {
    const e = (verdict: string) => [
      { verdict: 'NOT_VALID', source: 'REVIEWER', weight: 1, createdAt: at(2) },
      { verdict, source: 'CONTEST', weight: 1, createdAt: at(4) },
    ]
    expect(explainRequest(base({ contestedAt: at(3), entries: e('VALID') }))).toMatchObject({ source: 'CONTEST', contest: 'settledChanged' })
    expect(explainRequest(base({ contestedAt: at(3), entries: e('NOT_VALID') })).contest).toBe('settledKept')
  })
  it('has no verdict for a withdrawn request', () => {
    expect(explainRequest(base({ state: 'WITHDRAWN' })).verdict).toBeNull()
    expect(explainRequest(base({ state: 'WITHDRAWN', contestedAt: at(3) })).contest).toBe('none')
  })
})
