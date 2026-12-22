/** Number and change formatting for the Trends page. Pure, safe on server and client. */

export const fmtN = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 0 })

/** One decimal at most, ".0" dropped: 91, 91.4. */
export const fmtNum = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 1 })

export const fmtPct = (n: number | null | undefined) => (n == null ? '—' : `${fmtNum(n)}%`)

export const fmtDays = (n: number | null | undefined) => (n == null ? '—' : fmtNum(n))

export const plural = (n: number, one: string, many = `${one}s`) => `${fmtNum(n)} ${n === 1 ? one : many}`

/** Percentage change between two counts, rounded; null when it can't be computed. */
export function pctChange(current: number, previous: number | null): number | null {
  if (previous == null || previous === 0) return null
  return Math.round(((current - previous) / previous) * 100)
}

export type Direction = 'up' | 'down' | 'flat'
export const directionOf = (diff: number): Direction => (diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat')

const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '')

/** "+2.1 pts", "−0.4 pts" */
export const fmtPts = (diff: number) => `${sign(diff)}${fmtNum(Math.abs(diff))} pts`
/** "+12%", "−8%" */
export const fmtChangePct = (pct: number) => `${sign(pct)}${fmtNum(Math.abs(pct))}%`
/** "−1 day", "+2.5 days" */
export const fmtDayDiff = (diff: number) => `${sign(diff)}${fmtNum(Math.abs(diff))} ${Math.abs(diff) === 1 ? 'day' : 'days'}`

/** "ZTE, BYON and UNIT-T" */
export function joinNames(names: string[]) {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export const OTHER_PARTNERS = 'Other partners'

/** A round axis maximum and step for counts: about five gridlines. */
export function countAxis(max: number): { max: number; step: number } {
  const steps = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000]
  const step = steps.find(s => s * 5 >= max) ?? Math.ceil(max / 5 / 1000) * 1000
  return { max: Math.max(step, Math.ceil(max / step) * step), step }
}
