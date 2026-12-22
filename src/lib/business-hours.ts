import { brusselsStartOfDay, isBusinessDay, type Ymd } from '@/lib/be-calendar'
import { brusselsYmd } from '@/lib/time-frames'

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

const nextDay = (d: Ymd): Ymd => new Date(Date.parse(`${d}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10)

/**
 * Hours between `from` and `to` that fall inside the working window
 * [startHour, endHour] (Brussels time) on Belgian business days. Fractional, never negative.
 */
export function businessHoursBetween(from: Date, to: Date, startHour: number, endHour: number): number {
  const a = from.getTime()
  const b = to.getTime()
  if (!(b > a) || !(endHour > startHour)) return 0

  const last = brusselsYmd(to)
  let ms = 0
  for (let day = brusselsYmd(from); day <= last; day = nextDay(day)) {
    if (!isBusinessDay(day)) continue
    const dayStart = brusselsStartOfDay(day).getTime()
    const lo = Math.max(a, dayStart + startHour * HOUR_MS)
    const hi = Math.min(b, dayStart + endHour * HOUR_MS)
    if (hi > lo) ms += hi - lo
  }
  return ms / HOUR_MS
}
