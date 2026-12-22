import { describe, it, expect } from 'vitest'
import { addBusinessDaysTo, businessDaysSince, isSameDay } from './business-days'

describe('businessDaysSince', () => {
  it('skips the Christmas holiday and the weekend', () => {
    expect(businessDaysSince(new Date('2026-12-24T10:00:00+01:00'), new Date('2026-12-28T09:00:00+01:00'))).toBe(1)
  })
})

describe('addBusinessDaysTo', () => {
  it('skips Christmas, Boxing Day-weekend and returns Brussels midnight', () => {
    expect(addBusinessDaysTo(new Date('2026-12-23T12:00:00+01:00'), 3).toISOString())
      .toBe(new Date('2026-12-29T00:00:00+01:00').toISOString())
  })
})

describe('isSameDay', () => {
  it('compares Brussels days, not UTC days', () => {
    expect(isSameDay(new Date('2026-12-14T23:30:00Z'), new Date('2026-12-15T10:00:00Z'))).toBe(true)
    expect(isSameDay(new Date('2026-12-14T22:30:00Z'), new Date('2026-12-15T10:00:00Z'))).toBe(false)
  })
})
