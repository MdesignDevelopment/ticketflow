import { describe, it, expect } from 'vitest'
import { weekOf } from './be-calendar'
import {
  backlogAt, completionSplit, periodFigures, weeklySeries, weeksForFrame, type FigureTicket,
} from './report-figures'
import type { StatusChange } from './status-history'

const d = (s: string) => new Date(s)
const L2 = 'ESCALATED_TO_L2'
const ch = (createdAt: string, oldValue: string | null, newValue: string | null): StatusChange => ({ createdAt: d(createdAt), oldValue, newValue })

// 2026-12-07 is a Monday (week W50); Brussels is UTC+1 in December.
const HIST = d('2026-01-01T00:00:00Z')
const NOW = d('2026-12-20T12:00:00Z')
const W50 = { from: '2026-12-07', to: '2026-12-11' }
const W51 = { from: '2026-12-14', to: '2026-12-18' }

function tk(over: Partial<FigureTicket> = {}): FigureTicket {
  return { id: 'a', receivedAt: d('2026-12-07T09:00:00Z'), status: 'IN_PROGRESS', actualEnd: null, isOutlier: false, statusRows: [], ...over }
}

describe('received', () => {
  it('counts a weekend-received ticket in the next week', () => {
    const t = tk({ receivedAt: d('2026-12-12T10:00:00Z') }) // Saturday
    expect(periodFigures([t], W50, HIST, NOW).received.count).toBe(0)
    expect(periodFigures([t], W51, HIST, NOW).received.ids).toEqual(['a'])
    expect(periodFigures([t], { from: '2026-12-14', to: '2026-12-14' }, HIST, NOW).received.count).toBe(1)
  })
})

describe('solved', () => {
  it('takes the solve event from the status history', () => {
    const t = tk({ status: 'DONE', statusRows: [ch('2026-12-09T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    expect(periodFigures([t], W50, HIST, NOW).solved.ids).toEqual(['a'])
    expect(periodFigures([t], W51, HIST, NOW).solved.count).toBe(0)
  })
  it('falls back to the end of the actualEnd day when a done ticket has no solve row', () => {
    const t = tk({ status: 'DONE', actualEnd: d('2026-12-15T00:00:00Z') })
    expect(periodFigures([t], W50, HIST, NOW).solved.count).toBe(0)
    expect(periodFigures([t], W51, HIST, NOW).solved.count).toBe(1)
  })
  it('has no solve event without a solve row or actualEnd, or when not done', () => {
    expect(periodFigures([tk({ status: 'DONE' })], W50, HIST, NOW).solved.count).toBe(0)
    expect(periodFigures([tk({ status: 'IN_PROGRESS', actualEnd: d('2026-12-09T00:00:00Z') })], W50, HIST, NOW).solved.count).toBe(0)
  })
  it('rolls a weekend solve to the next week', () => {
    const t = tk({ status: 'DONE', statusRows: [ch('2026-12-13T10:00:00Z', 'IN_PROGRESS', 'DONE')] }) // Sunday
    expect(periodFigures([t], W50, HIST, NOW).solved.count).toBe(0)
    expect(periodFigures([t], W51, HIST, NOW).solved.count).toBe(1)
  })
  it('does not count a Done to Done-by-L2 switch as a new solve', () => {
    const t = tk({
      status: 'DONE_BY_L2',
      statusRows: [ch('2026-12-08T10:00:00Z', 'IN_PROGRESS', 'DONE'), ch('2026-12-15T10:00:00Z', 'DONE', 'DONE_BY_L2')],
    })
    expect(periodFigures([t], W50, HIST, NOW).solved.count).toBe(1)
    expect(periodFigures([t], W51, HIST, NOW).solved.count).toBe(0)
  })
  it('counts a reopened and re-solved ticket in both weeks, once within a week', () => {
    const t = tk({
      status: 'DONE',
      statusRows: [
        ch('2026-12-08T10:00:00Z', 'IN_PROGRESS', 'DONE'),
        ch('2026-12-09T10:00:00Z', 'DONE', 'REOPENED'),
        ch('2026-12-10T10:00:00Z', 'REOPENED', 'DONE'),
        ch('2026-12-15T10:00:00Z', 'DONE', 'REOPENED'),
        ch('2026-12-16T10:00:00Z', 'REOPENED', 'DONE'),
      ],
    })
    const w50 = periodFigures([t], W50, HIST, NOW)
    expect(w50.solved).toEqual({ count: 1, ids: ['a'] })
    expect(w50.resolution.count).toBe(1) // one resolution time per solved ticket: its last solve in the week
    expect(periodFigures([t], W51, HIST, NOW).solved.count).toBe(1)
  })
})

describe('completion rate', () => {
  it('is null when nothing was received', () => {
    expect(periodFigures([], W50, HIST, NOW).completionPct).toBeNull()
  })
  it('is one decimal and may exceed 100', () => {
    const a = tk({ id: 'a' })
    const b = tk({ id: 'b', receivedAt: d('2026-11-02T09:00:00Z'), status: 'DONE', statusRows: [ch('2026-12-08T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    const c = tk({ id: 'c', receivedAt: d('2026-11-02T09:00:00Z'), status: 'DONE', statusRows: [ch('2026-12-09T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    const f = periodFigures([a, b, c], W50, HIST, NOW)
    expect(f.received.count).toBe(1)
    expect(f.solved.count).toBe(2)
    expect(f.completionPct).toBe(200)
    const g = periodFigures([a, tk({ id: 'x' }), tk({ id: 'y', status: 'DONE', statusRows: [ch('2026-12-08T10:00:00Z', 'IN_PROGRESS', 'DONE')] })], W50, HIST, NOW)
    expect(g.completionPct).toBe(33.3)
  })
})

describe('resolution time', () => {
  // Received Mon 7 09:00, solved Fri 11 12:00: 4 business days.
  const solve = ch('2026-12-11T12:00:00Z', 'IN_PROGRESS', 'DONE')
  it('is the business days from received to solved', () => {
    const f = periodFigures([tk({ status: 'DONE', statusRows: [solve] })], W50, HIST, NOW)
    expect(f.resolution).toMatchObject({ avg: 4, count: 1, excluded: 0, outliers: 0, ids: ['a'] })
  })
  it('subtracts the business days spent on hold', () => {
    const rows = [ch('2026-12-08T09:00:00Z', 'IN_PROGRESS', 'ON_HOLD'), ch('2026-12-10T09:00:00Z', 'ON_HOLD', 'IN_PROGRESS'), solve]
    expect(periodFigures([tk({ status: 'DONE', statusRows: rows })], W50, HIST, NOW).resolution.avg).toBe(2)
  })
  it('subtracts an L2 interval that closed before the solve, on top of an on-hold one', () => {
    const rows = [
      ch('2026-12-07T10:00:00Z', 'IN_PROGRESS', L2), ch('2026-12-08T10:00:00Z', L2, 'IN_PROGRESS'), // 1 day
      ch('2026-12-09T09:00:00Z', 'IN_PROGRESS', 'ON_HOLD'), ch('2026-12-10T09:00:00Z', 'ON_HOLD', 'IN_PROGRESS'), // 1 day
      solve,
    ]
    expect(periodFigures([tk({ status: 'DONE', statusRows: rows })], W50, HIST, NOW).resolution.avg).toBe(2)
  })
  it('ends an interval still open at the solve at the solve instant', () => {
    const rows = [ch('2026-12-08T09:00:00Z', 'IN_PROGRESS', L2), ch('2026-12-11T12:00:00Z', L2, 'DONE_BY_L2')]
    // 4 business days total, L2 from Tue 8 to Fri 11 = 3 -> 1
    expect(periodFigures([tk({ status: 'DONE_BY_L2', statusRows: rows })], W50, HIST, NOW).resolution.avg).toBe(1)
  })
  it('never goes below 0', () => {
    const rows = [ch('2026-12-07T10:00:00Z', 'IN_PROGRESS', 'ON_HOLD'), solve]
    const t = tk({ status: 'DONE', statusRows: rows })
    expect(periodFigures([t], W50, HIST, NOW).resolution.avg).toBe(0)
  })
  it('excludes tickets received before the history began', () => {
    const f = periodFigures([tk({ status: 'DONE', statusRows: [solve] })], W50, d('2026-12-08T00:00:00Z'), NOW)
    expect(f.solved.count).toBe(1)
    expect(f.resolution).toMatchObject({ avg: null, count: 0, excluded: 1, excludedIds: ['a'] })
  })
  it('excludes outliers and counts them apart', () => {
    const t = tk({ status: 'DONE', isOutlier: true, statusRows: [solve] })
    const f = periodFigures([t, tk({ id: 'b', status: 'DONE', statusRows: [solve] })], W50, HIST, NOW)
    expect(f.solved.count).toBe(2)
    expect(f.resolution).toMatchObject({ avg: 4, count: 1, outliers: 1, outlierIds: ['a'] })
  })
  it('averages with one decimal', () => {
    const mk = (id: string, solvedAt: string) => tk({ id, status: 'DONE', statusRows: [ch(solvedAt, 'IN_PROGRESS', 'DONE')] })
    const f = periodFigures([mk('a', '2026-12-08T10:00:00Z'), mk('b', '2026-12-09T10:00:00Z'), mk('c', '2026-12-11T10:00:00Z')], W50, HIST, NOW)
    expect(f.resolution.avg).toBe(2.3) // (1 + 2 + 4) / 3
  })
})

describe('backlog', () => {
  const t = tk({ status: 'DONE', statusRows: [ch('2026-12-11T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
  it('reconstructs the status across a change at the cut-off', () => {
    expect(backlogAt([t], d('2026-12-11T09:59:59.999Z'), HIST)).toEqual({ count: 1, ids: ['a'] })
    expect(backlogAt([t], d('2026-12-11T10:00:00Z'), HIST)).toEqual({ count: 0, ids: [] })
  })
  it('ignores tickets not yet received', () => {
    expect(backlogAt([t], d('2026-12-06T00:00:00Z'), HIST).count).toBe(0)
  })
  it('counts On hold, L2 and Reopened as open', () => {
    const ts = ['ON_HOLD', L2, 'REOPENED', 'NOT_YET_STARTED', 'DONE'].map((status, i) => tk({ id: `t${i}`, status }))
    expect(backlogAt(ts, NOW, HIST).count).toBe(4)
  })
  it('is unavailable (null, not 0) before the history began', () => {
    expect(backlogAt([t], d('2026-12-08T00:00:00Z'), d('2026-12-09T00:00:00Z'))).toEqual({ count: null, ids: [] })
  })
})

describe('weeklySeries', () => {
  it('flags the running week partial and reads its backlog at now', () => {
    const w50 = weekOf(d('2026-12-08T09:00:00Z'))
    const w51 = weekOf(d('2026-12-15T09:00:00Z'))
    const now = d('2026-12-16T09:00:00Z')
    const t = tk({ status: 'DONE', statusRows: [ch('2026-12-16T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    const [a, b] = weeklySeries([t], [w50, w51], HIST, now)
    expect(a).toMatchObject({ partial: false, backlog: { count: 1 }, received: { count: 1 }, solved: { count: 0 } })
    expect(a.week).toEqual({ id: w50.id, monday: '2026-12-07', friday: '2026-12-11' })
    expect(b.partial).toBe(true)
    expect(b.backlog.count).toBe(1) // solved after `now`
  })
  it('marks weeks before the history as unavailable', () => {
    const [p] = weeklySeries([tk()], [weekOf(d('2026-12-08T09:00:00Z'))], d('2026-12-20T00:00:00Z'), NOW)
    expect(p.backlog.count).toBeNull()
  })
})

describe('completionSplit', () => {
  it('sums to received, with Reopened under in progress', () => {
    const ts = [
      tk({ id: 'done', status: 'DONE', statusRows: [ch('2026-12-09T10:00:00Z', 'IN_PROGRESS', 'DONE')] }),
      tk({ id: 'l2', status: L2 }),
      tk({ id: 'hold', status: 'ON_HOLD' }),
      tk({ id: 'new', status: 'NOT_YET_STARTED' }),
      tk({ id: 'prog', status: 'IN_PROGRESS' }),
      tk({ id: 'reo', status: 'REOPENED' }),
      tk({ id: 'other', receivedAt: d('2026-12-15T09:00:00Z') }),
    ]
    const s = completionSplit(ts, W50, NOW)
    expect(s.solved.ids).toEqual(['done'])
    expect(s.atL2.ids).toEqual(['l2'])
    expect(s.onHold.ids).toEqual(['hold'])
    expect(s.notStarted.ids).toEqual(['new'])
    expect(s.inProgress.ids.sort()).toEqual(['prog', 'reo'])
    const total = s.solved.count + s.atL2.count + s.onHold.count + s.notStarted.count + s.inProgress.count
    expect(total).toBe(periodFigures(ts, W50, HIST, NOW).received.count)
    expect(s.cutoff).toBe('2026-12-11T22:59:59.999Z')
  })
  it('reads the status at the end of the range, not today', () => {
    const t = tk({ status: 'DONE', statusRows: [ch('2026-12-14T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    expect(completionSplit([t], W50, NOW).inProgress.count).toBe(1)
    expect(completionSplit([t], W51, NOW).solved.count).toBe(0) // received in W50, not W51
  })
  it('uses now as cut-off while the range is running', () => {
    const now = d('2026-12-09T12:00:00Z')
    const t = tk({ status: 'DONE', statusRows: [ch('2026-12-10T10:00:00Z', 'IN_PROGRESS', 'DONE')] })
    const s = completionSplit([t], W50, now)
    expect(s.cutoff).toBe(now.toISOString())
    expect(s.inProgress.count).toBe(1)
  })
})

describe('weeksForFrame', () => {
  it('gives the minimum number of weeks for a 1-week range', () => {
    const w = weeksForFrame(W50, 12)
    expect(w).toHaveLength(12)
    expect(w[11].monday).toBe('2026-12-07')
    expect(w[0].monday).toBe('2026-09-21')
  })
  it('gives every week of a longer range', () => {
    const w = weeksForFrame({ from: '2026-08-03', to: '2026-12-18' }, 12)
    expect(w).toHaveLength(20)
    expect(w[0].monday).toBe('2026-08-03')
    expect(w[19].monday).toBe('2026-12-14')
  })
  it('uses the calendar week of a weekend end date', () => {
    expect(weeksForFrame({ from: '2026-12-07', to: '2026-12-13' }, 2).map(x => x.monday)).toEqual(['2026-11-30', '2026-12-07'])
  })
})
