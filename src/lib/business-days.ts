import { addBusinessDays, brusselsStartOfDay, businessDaysBetween } from '@/lib/be-calendar'
import { brusselsYmd } from '@/lib/time-frames'

/** True when both instants fall on the same Brussels calendar day (independent of the server timezone). */
export function isSameDay(a: Date, b: Date): boolean {
  return brusselsYmd(a) === brusselsYmd(b)
}

/** Whole Belgian business days (Mon-Fri, Belgian public holidays skipped) from `from` to `now` (min 0). */
export function businessDaysSince(from: Date, now: Date): number {
  return businessDaysBetween(from, now)
}

/** Start of the Brussels day that is `n` Belgian business days after `d` (Belgian public holidays skipped). */
export function addBusinessDaysTo(d: Date, n: number): Date {
  return brusselsStartOfDay(addBusinessDays(brusselsYmd(d), n))
}

const TZ = 'Europe/Brussels'

/** Parts of `d` as seen in Brussels, so output is the same on a UTC server and in the browser. */
function brusselsParts(d: Date, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts }).formatToParts(d)
  return Object.fromEntries(parts.map(p => [p.type, p.value]))
}

/** "17 Nov" */
export function formatDayMonth(d: Date): string {
  const p = brusselsParts(d, { day: 'numeric', month: 'short' })
  return `${p.day} ${p.month}`
}

/** "Wed 16 Dec" */
export function formatWeekdayDayMonth(d: Date): string {
  const p = brusselsParts(d, { weekday: 'short', day: 'numeric', month: 'short' })
  return `${p.weekday} ${p.day} ${p.month}`
}

/** "Monday 14 Dec 2026" */
export function formatFullDate(d: Date): string {
  const p = brusselsParts(d, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
  return `${p.weekday} ${p.day} ${p.month} ${p.year}`
}

/** "14/12/2026" (Brussels) */
export function formatNumericDate(d: Date): string {
  const p = brusselsParts(d, { day: '2-digit', month: '2-digit', year: 'numeric' })
  return `${p.day}/${p.month}/${p.year}`
}

/** "14/12/2026 09:15" (Brussels) */
export function formatNumericDateTime(d: Date): string {
  return `${formatNumericDate(d)} ${formatTime(d)}`
}

/** "09:15" (24h) */
export function formatTime(d: Date): string {
  const p = brusselsParts(d, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return `${p.hour}:${p.minute}`
}
