import { brusselsYmd } from '@/lib/time-frames'

/** Calendar day in Europe/Brussels, formatted `yyyy-mm-dd`. */
export type Ymd = string

const DAY_MS = 86_400_000
const parse = (d: Ymd) => new Date(`${d}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (d: Ymd, n: number): Ymd => fmt(new Date(parse(d).getTime() + n * DAY_MS))
const dow = (d: Ymd) => (parse(d).getUTCDay() + 6) % 7 // Monday = 0
const pad = (n: number) => String(n).padStart(2, '0')

/** Easter Sunday of `year` (Anonymous Gregorian / Meeus algorithm). */
export function easterSunday(year: number): Ymd {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${pad(month)}-${pad(day)}`
}

const holidayCache = new Map<number, { date: Ymd; name: string }[]>()
const holidaySetCache = new Map<number, Set<Ymd>>()

/** The 10 Belgian public holidays of `year`, sorted by date. */
export function belgianHolidays(year: number): { date: Ymd; name: string }[] {
  const cached = holidayCache.get(year)
  if (cached) return cached
  const easter = easterSunday(year)
  const list = [
    { date: `${year}-01-01`, name: 'New Year' },
    { date: addDays(easter, 1), name: 'Easter Monday' },
    { date: `${year}-05-01`, name: 'Labour Day' },
    { date: addDays(easter, 39), name: 'Ascension Thursday' },
    { date: addDays(easter, 50), name: 'Whit Monday' },
    { date: `${year}-07-21`, name: 'National Day' },
    { date: `${year}-08-15`, name: 'Assumption' },
    { date: `${year}-11-01`, name: 'All Saints' },
    { date: `${year}-11-11`, name: 'Armistice' },
    { date: `${year}-12-25`, name: 'Christmas' },
  ].sort((x, y) => x.date.localeCompare(y.date))
  holidayCache.set(year, list)
  holidaySetCache.set(year, new Set(list.map(h => h.date)))
  return list
}

/** True when `day` is a Belgian public holiday. */
export function isHoliday(day: Ymd): boolean {
  const year = Number(day.slice(0, 4))
  if (!holidaySetCache.has(year)) belgianHolidays(year)
  return holidaySetCache.get(year)!.has(day)
}

/** True when `day` is Monday-Friday and not a Belgian public holiday. */
export function isBusinessDay(day: Ymd): boolean {
  return dow(day) < 5 && !isHoliday(day)
}

/** `day` itself when it is a business day, otherwise the next business day. */
export function nextBusinessDay(day: Ymd): Ymd {
  let d = day
  while (!isBusinessDay(d)) d = addDays(d, 1)
  return d
}

/** The n-th business day after `day` (n >= 0; n = 0 returns nextBusinessDay(day)). */
export function addBusinessDays(day: Ymd, n: number): Ymd {
  let d = nextBusinessDay(day)
  for (let left = n; left > 0; left--) d = nextBusinessDay(addDays(d, 1))
  return d
}

const brusselsParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
})

/** The instant of 00:00 Brussels on `day` (DST-correct). */
export function brusselsStartOfDay(day: Ymd): Date {
  const base = parse(day).getTime()
  // Brussels is UTC+1 (winter) or UTC+2 (summer); pick the offset for which the local time is exactly 00:00 of `day`.
  for (const offsetH of [2, 1]) {
    const t = new Date(base - offsetH * 3_600_000)
    const p = Object.fromEntries(brusselsParts.formatToParts(t).map(x => [x.type, x.value]))
    if (`${p.year}-${p.month}-${p.day}` === day && p.hour === '00') return t
  }
  return new Date(base - 3_600_000)
}

/** The instant of 23:59:59.999 Brussels on `day`. */
export function brusselsEndOfDay(day: Ymd): Date {
  return new Date(brusselsStartOfDay(addDays(day, 1)).getTime() - 1)
}

/** `at` when its Brussels day is a business day, else 00:00 Brussels of the next business day. */
export function effectiveStart(at: Date): Date {
  const day = brusselsYmd(at)
  return isBusinessDay(day) ? at : brusselsStartOfDay(nextBusinessDay(day))
}

/** Business days d with startDay < d <= toDay (startDay = Brussels day of effectiveStart(from)); never negative. */
export function businessDaysBetween(from: Date, to: Date): number {
  const start = brusselsYmd(effectiveStart(from))
  const end = brusselsYmd(to)
  let count = 0
  for (let d = addDays(start, 1); d <= end; d = addDays(d, 1)) if (isBusinessDay(d)) count++
  return count
}

/** A Monday-Friday week; `start` = Monday 00:00 Brussels, `cutoff` = Friday 23:59:59.999 Brussels. */
export interface Week { id: string; monday: Ymd; friday: Ymd; start: Date; cutoff: Date }

function isoWeekId(monday: Ymd): string {
  const thursday = addDays(monday, 3)
  const year = Number(thursday.slice(0, 4))
  const jan1 = `${year}-01-01`
  const week = Math.floor((parse(thursday).getTime() - parse(jan1).getTime()) / DAY_MS / 7) + 1
  return `${year}-W${pad(week)}`
}

function makeWeek(monday: Ymd): Week {
  const friday = addDays(monday, 4)
  return { id: isoWeekId(monday), monday, friday, start: brusselsStartOfDay(monday), cutoff: brusselsEndOfDay(friday) }
}

/** The week an instant belongs to, by its effective start day (weekends/holidays roll to the next business day's week). */
export function weekOf(at: Date): Week {
  const day = brusselsYmd(effectiveStart(at))
  return makeWeek(addDays(day, -dow(day)))
}

/** The week with ISO id `YYYY-Www`; throws on a malformed id. */
export function weekById(id: string): Week {
  const m = /^(\d{4})-W(\d{2})$/.exec(id)
  if (!m) throw new Error(`Invalid week id: ${id}`)
  const year = Number(m[1])
  const w = Number(m[2])
  if (w < 1 || w > 53) throw new Error(`Invalid week id: ${id}`)
  const jan4 = `${year}-01-04` // always in ISO week 1
  const monday = addDays(addDays(jan4, -dow(jan4)), (w - 1) * 7)
  const week = makeWeek(monday)
  if (week.id !== id) throw new Error(`Invalid week id: ${id}`)
  return week
}

/** `count` consecutive weeks, oldest first, the last one being `week`. */
export function weeksEndingWith(week: Week, count: number): Week[] {
  const out: Week[] = []
  for (let i = count - 1; i >= 0; i--) out.push(makeWeek(addDays(week.monday, -7 * i)))
  return out
}

/** The most recent week whose cutoff is <= `now`. */
export function lastCompletedWeek(now: Date): Week {
  const day = brusselsYmd(now)
  let week = makeWeek(addDays(day, -dow(day)))
  if (week.cutoff.getTime() > now.getTime()) week = makeWeek(addDays(week.monday, -7))
  return week
}
