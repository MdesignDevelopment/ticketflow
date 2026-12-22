import { describe, expect, it } from 'vitest'
import { businessHoursBetween } from './business-hours'

// December 2026 is CET (UTC+1): Brussels local time = UTC + 1h.
const at = (day: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return new Date(Date.parse(`${day}T00:00:00Z`) + (h - 1) * 3_600_000 + m * 60_000)
}

describe('businessHoursBetween', () => {
  it('counts hours inside one working day', () => {
    expect(businessHoursBetween(at('2026-12-21', '10:00'), at('2026-12-21', '12:30'), 9, 17)).toBe(2.5)
  })
  it('skips the weekend', () => {
    expect(businessHoursBetween(at('2026-12-18', '16:00'), at('2026-12-21', '10:00'), 9, 17)).toBe(2)
  })
  it('skips Belgian holidays (Christmas)', () => {
    expect(businessHoursBetween(at('2026-12-24', '16:00'), at('2026-12-28', '09:30'), 9, 17)).toBe(1.5)
  })
  it('is 0 across a weekend only', () => {
    expect(businessHoursBetween(at('2026-12-19', '12:00'), at('2026-12-20', '12:00'), 9, 17)).toBe(0)
  })
  it('is 0 outside working hours', () => {
    expect(businessHoursBetween(at('2026-12-21', '07:00'), at('2026-12-21', '08:30'), 9, 17)).toBe(0)
  })
  it('spans two days', () => {
    expect(businessHoursBetween(at('2026-12-21', '16:00'), at('2026-12-22', '18:00'), 9, 17)).toBe(9)
  })
  it('returns 0 for reversed inputs', () => {
    expect(businessHoursBetween(at('2026-12-22', '12:00'), at('2026-12-21', '12:00'), 9, 17)).toBe(0)
  })
  it('respects a custom window', () => {
    expect(businessHoursBetween(at('2026-12-21', '07:00'), at('2026-12-21', '18:00'), 8, 16)).toBe(8)
  })
})
