import { describe, expect, it } from 'vitest'
import {
  MAX_CELLS, compressDays, l2Scale, promiseStrip, ticketSituation,
  type SituationInput, type StripCell, type StripDay,
} from './situation'

const at = (iso: string) => new Date(`${iso}+01:00`)
const NOW = at('2026-12-21T10:00:00') // Monday

const SETTINGS = {
  promiseDays: 3, reminderAfterDays: 3, reopenWindowDays: 3,
  l2ReturnedUnansweredDays: 1, l2AgeEdgeShort: 5, l2AgeEdgeLong: 20,
}

function input(over: Partial<SituationInput>): SituationInput {
  return {
    status: 'NOT_YET_STARTED', onHoldReason: null,
    receivedAt: at('2026-12-18T09:00:00'), onHoldAt: null, lastReminderAt: null, updatedAt: NOW,
    solvedAt: null, actualEnd: null, firstReplyAt: null,
    partner: 'CAS-VOS', statusRows: [], now: NOW, settings: SETTINGS,
    ...over,
  }
}

const days = (cells: StripCell[]) => cells.filter((c): c is StripDay => c.type === 'day')
const summary = (cells: StripCell[]) =>
  cells.map(c => (c.type === 'gap' ? `…${c.hidden}` : `${c.ymd.slice(5)}:${c.kind}${c.label ? `:${c.label}` : ''}${c.today ? '*' : ''}`))

describe('ticketSituation', () => {
  it('new: the promise runs from the day it was received, holidays skipped', () => {
    const s = ticketSituation(input({}))
    expect(s.kind).toBe('new')
    if (s.kind !== 'new') return
    expect(s.title).toBe('Against the 3-day promise')
    expect(s.subPill?.label).toBe('Due Wed 23 Dec')
    // Fri 25 Dec is Christmas: the strip goes on with Mon 28.
    expect(summary(s.strip.cells)).toEqual([
      '12-18:teal:Opened', '12-21:teal:Today*', '12-22:teal', '12-23:teal:Due', '12-24:empty', '12-28:empty',
    ])
    expect(s.strip.caption).toBe('2 business days left. Business days, weekends skipped.')
  })

  it('in progress and late: late days are flagged and the pill says by how much', () => {
    const s = ticketSituation(input({ status: 'IN_PROGRESS', receivedAt: at('2026-12-11T09:00:00') }))
    if (s.kind !== 'inProgress') throw new Error(s.kind)
    expect(s.subPill).toMatchObject({ tone: 'danger', label: '3 days over the promise' })
    expect(s.strip.legend.map(l => l.label)).toEqual(['Within promise', 'Late', 'After the due day'])
  })

  it('waiting for the partner: the reminder is due three business days after asking', () => {
    const s = ticketSituation(input({
      status: 'ON_HOLD', onHoldReason: 'WAITING_PARTNER',
      receivedAt: at('2026-12-11T09:00:00'), firstReplyAt: at('2026-12-14T10:00:00'), onHoldAt: at('2026-12-16T11:00:00'),
    }))
    if (s.kind !== 'waitingPartner') throw new Error(s.kind)
    expect(s.pill.label).toBe('Waiting for CAS-VOS')
    expect(s.subPill).toMatchObject({ tone: 'danger', label: 'Reminder due today' })
    expect(summary(s.strip.cells).slice(0, 5)).toEqual([
      '12-16:empty:Asked', '12-17:empty', '12-18:empty', '12-21:strong:Remind*', '12-22:sand',
    ])
    expect(s.strip.caption).toBe('Confirmation sent Mon 14 Dec, within promise. Reminder after 3 business days.')
  })

  it('waiting for the partner: a reminder restarts the clock', () => {
    const s = ticketSituation(input({
      status: 'ON_HOLD', onHoldReason: 'WAITING_PARTNER',
      onHoldAt: at('2026-12-10T11:00:00'), lastReminderAt: at('2026-12-18T09:00:00'),
    }))
    if (s.kind !== 'waitingPartner') throw new Error(s.kind)
    expect(days(s.strip.cells)[0]).toMatchObject({ ymd: '2026-12-18', label: 'Reminded' })
    expect(s.subPill?.label).toBe('Reminder on Wed 23 Dec')
  })

  it('at L2: age in business days, on a scale that shows the old edge', () => {
    const s = ticketSituation(input({
      status: 'ESCALATED_TO_L2', escalatedAt: { at: at('2026-12-11T09:00:00'), known: true },
    }))
    if (s.kind !== 'atL2') throw new Error(s.kind)
    expect(s.subPill).toMatchObject({ tone: 'warning', label: '6 business days' })
    expect(s.scale).toEqual({ ageDays: 6, short: 5, long: 20, max: 30 })
    expect(s.caption).toMatch(/^Escalated Fri 11 Dec\. Counts as old from /)
  })

  it('back from L2: flagged after more than the setting without a change', () => {
    const s = ticketSituation(input({
      status: 'IN_PROGRESS',
      statusRows: [
        { oldValue: 'NOT_YET_STARTED', newValue: 'ESCALATED_TO_L2', createdAt: at('2026-12-10T10:00:00') },
        { oldValue: 'ESCALATED_TO_L2', newValue: 'IN_PROGRESS', createdAt: at('2026-12-17T15:00:00') },
      ],
    }))
    if (s.kind !== 'backFromL2') throw new Error(s.kind)
    expect(s.flagged).toBe(true)
    expect(s.pill.label).toBe('Back from L2, not answered')
    expect(summary(s.strip.cells)).toEqual(['12-17:empty:Back', '12-18:empty', '12-21:flag:Flagged*', '12-22:sand', '12-23:sand'])
  })

  it('solved: reopenable for three business days, then closed', () => {
    const s = ticketSituation(input({ status: 'DONE', solvedAt: at('2026-12-18T16:00:00') }))
    if (s.kind !== 'solved') throw new Error(s.kind)
    expect(s.subPill?.label).toBe('Reopenable until Wed 23 Dec')
    expect(summary(s.strip.cells)).toEqual([
      '12-18:teal:Solved', '12-21:teal:Today*', '12-22:teal', '12-23:teal', '12-24:sand:Closed', '12-28:sand',
    ])
    expect(s.strip.caption).toBe('Solved the day it arrived, within promise.')
  })

  it('closed: the whole life of the ticket, and the day it closed', () => {
    const s = ticketSituation(input({ status: 'DONE', receivedAt: at('2026-12-10T09:00:00'), solvedAt: at('2026-12-14T16:00:00') }))
    if (s.kind !== 'closed') throw new Error(s.kind)
    expect(s.closedDay).toBe('2026-12-18')
    expect(summary(s.strip!.cells)).toEqual([
      '12-10:teal:Opened', '12-11:teal', '12-14:teal:Solved', '12-15:empty', '12-16:empty', '12-17:empty', '12-18:sand:Closed',
    ])
    expect(s.strip!.caption).toBe('Solved in 2 business days, within promise.')
  })

  it('a solved ticket without a solved date counts as closed', () => {
    const s = ticketSituation(input({ status: 'DONE_BY_L2' }))
    expect(s).toMatchObject({ kind: 'closed', strip: null, closedDay: null })
  })
})

describe('compressDays', () => {
  it('folds a long span into gap cells and keeps the anchors', () => {
    const strip = promiseStrip('2026-10-01', 'Opened', 3, '2026-12-21')
    const shown = days(strip.cells)
    expect(shown.length).toBeLessThanOrEqual(MAX_CELLS)
    expect(shown.map(d => d.ymd)).toEqual(expect.arrayContaining(['2026-10-01', strip.dueDay, '2026-12-21']))
    expect(strip.cells.some(c => c.type === 'gap')).toBe(true)
  })

  it('leaves short spans alone', () => {
    const d: StripDay[] = ['2026-12-21', '2026-12-22'].map(ymd => ({ type: 'day', ymd, kind: 'empty', today: false }))
    expect(compressDays(d, new Set())).toEqual(d)
  })
})

describe('l2Scale', () => {
  it('grows past 30 for very old escalations', () => {
    expect(l2Scale(47, 5, 20).max).toBe(50)
  })
})
