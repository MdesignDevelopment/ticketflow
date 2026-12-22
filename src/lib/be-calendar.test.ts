import { describe, expect, it } from 'vitest'
import {
  addBusinessDays, belgianHolidays, brusselsStartOfDay, businessDaysBetween, easterSunday, effectiveStart,
  isBusinessDay, lastCompletedWeek, weekById, weekOf, weeksEndingWith,
} from '@/lib/be-calendar'

const t = (s: string) => new Date(s)

describe('easterSunday', () => {
  it('computes known dates', () => {
    expect(easterSunday(2026)).toBe('2026-04-05')
    expect(easterSunday(2027)).toBe('2027-03-28')
    expect(easterSunday(2024)).toBe('2024-03-31')
    expect(easterSunday(2025)).toBe('2025-04-20')
  })
})

describe('belgianHolidays', () => {
  it('lists the 10 holidays of 2026 sorted', () => {
    expect(belgianHolidays(2026).map(h => h.date)).toEqual([
      '2026-01-01', '2026-04-06', '2026-05-01', '2026-05-14', '2026-05-25',
      '2026-07-21', '2026-08-15', '2026-11-01', '2026-11-11', '2026-12-25',
    ])
  })
  it('handles 2027 movable holidays', () => {
    const dates = belgianHolidays(2027).map(h => h.date)
    expect(dates).toContain('2027-03-29')
    expect(dates).toContain('2027-05-06')
    expect(dates).toContain('2027-05-17')
  })
})

describe('isBusinessDay', () => {
  it('handles weekends and holidays', () => {
    expect(isBusinessDay('2026-12-12')).toBe(false)
    expect(isBusinessDay('2026-12-25')).toBe(false)
    expect(isBusinessDay('2026-12-14')).toBe(true)
  })
})

describe('addBusinessDays', () => {
  it('skips weekends and holidays', () => {
    expect(addBusinessDays('2026-12-23', 3)).toBe('2026-12-29')
    expect(addBusinessDays('2026-12-12', 0)).toBe('2026-12-14')
  })
})

describe('businessDaysBetween / effectiveStart', () => {
  it('skips the Christmas holiday', () => {
    expect(businessDaysBetween(t('2026-12-24T10:00:00+01:00'), t('2026-12-28T09:00:00+01:00'))).toBe(1)
  })
  it('Thu to next Mon is 2', () => {
    expect(businessDaysBetween(t('2026-12-10T10:00:00+01:00'), t('2026-12-14T09:00:00+01:00'))).toBe(2)
  })
  it('weekend receipt starts next business day', () => {
    const from = t('2026-12-12T11:00:00+01:00')
    expect(businessDaysBetween(from, t('2026-12-14T16:00:00+01:00'))).toBe(0)
    expect(businessDaysBetween(from, t('2026-12-15T09:00:00+01:00'))).toBe(1)
  })
  it('same day and reversed are 0', () => {
    expect(businessDaysBetween(t('2026-12-15T09:00:00+01:00'), t('2026-12-15T17:00:00+01:00'))).toBe(0)
    expect(businessDaysBetween(t('2026-12-16T09:00:00+01:00'), t('2026-12-15T09:00:00+01:00'))).toBe(0)
  })
  it('effectiveStart rolls a Saturday to Monday 00:00', () => {
    expect(effectiveStart(t('2026-12-12T11:00:00+01:00')).toISOString()).toBe('2026-12-13T23:00:00.000Z')
    const wed = t('2026-12-16T10:00:00+01:00')
    expect(effectiveStart(wed)).toBe(wed)
  })
})

describe('weeks', () => {
  it('weekOf', () => {
    const w = weekOf(t('2026-12-16T10:00:00+01:00'))
    expect(w.id).toBe('2026-W51')
    expect(w.monday).toBe('2026-12-14')
    expect(w.friday).toBe('2026-12-18')
    expect(w.cutoff.toISOString()).toBe('2026-12-18T22:59:59.999Z')
    expect(w.start.toISOString()).toBe('2026-12-13T23:00:00.000Z')
    expect(weekOf(t('2026-12-12T11:00:00+01:00')).id).toBe('2026-W51')
    expect(weekOf(t('2026-12-11T22:00:00+01:00')).id).toBe('2026-W50')
  })
  it('ISO year edges', () => {
    expect(weekOf(t('2026-12-31T10:00:00+01:00')).id).toBe('2026-W53')
    expect(weekOf(t('2027-01-04T10:00:00+01:00')).id).toBe('2027-W01')
  })
  it('weekById / weeksEndingWith', () => {
    const w = weekOf(t('2026-12-16T10:00:00+01:00'))
    expect(weekById(w.id)).toEqual(w)
    expect(weekById('2026-W53').monday).toBe('2026-12-28')
    expect(weeksEndingWith(w, 3).map(x => x.id)).toEqual(['2026-W49', '2026-W50', '2026-W51'])
    expect(() => weekById('2026-51')).toThrow()
    expect(() => weekById('2026-W54')).toThrow()
  })
  it('lastCompletedWeek', () => {
    expect(lastCompletedWeek(t('2026-12-18T15:00:00+01:00')).id).toBe('2026-W50')
    expect(lastCompletedWeek(t('2026-12-19T10:00:00+01:00')).id).toBe('2026-W51')
  })
})

describe('brusselsStartOfDay', () => {
  it('is DST-correct', () => {
    expect(brusselsStartOfDay('2026-03-29').toISOString()).toBe('2026-03-28T23:00:00.000Z')
    expect(brusselsStartOfDay('2026-10-25').toISOString()).toBe('2026-10-24T22:00:00.000Z')
    expect(brusselsStartOfDay('2026-07-01').toISOString()).toBe('2026-06-30T22:00:00.000Z')
    expect(brusselsStartOfDay('2026-12-14').toISOString()).toBe('2026-12-13T23:00:00.000Z')
  })
})
