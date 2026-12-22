/** Pure formatting and tile rules for the report PDF. Mirrors src/components/dashboard/CompareTile.tsx (a client file). */
import { formatDayMonth } from '@/lib/business-days'
import type { WeekPoint } from '@/lib/report-figures'

export type TileFormat = 'count' | 'percent' | 'days'
export type Tone = 'success' | 'danger' | 'neutral'

const r1 = (n: number) => Math.round(n * 10) / 10
const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '-' : '')
const abs1 = (n: number) => String(Math.abs(r1(n)))

export const fmt1 = (n: number) => n.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 1 })
export const ymdDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`)
export const dayMonth = (ymd: string) => formatDayMonth(ymdDate(ymd))
export const weekLabel = (w: WeekPoint) => `${dayMonth(w.week.monday)} – ${dayMonth(w.week.friday)}`

export function formatValue(n: number, format: TileFormat): string {
  if (format === 'count') return Math.round(n).toLocaleString('en')
  return r1(n).toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

export function formatChange(cur: number, prev: number, format: TileFormat): { text: string; sign: -1 | 0 | 1 } {
  const diff = format === 'count' ? cur - prev : r1(cur - prev)
  if (diff === 0) return { text: 'No change', sign: 0 }
  const s = sign(diff)
  const dir = diff > 0 ? 1 : -1
  if (format === 'count') {
    const pct = prev > 0 ? ` (${s}${Math.round((Math.abs(diff) / prev) * 100)}%)` : ''
    return { text: `${s}${Math.abs(diff)}${pct}`, sign: dir }
  }
  if (format === 'percent') return { text: `${s}${abs1(diff)} pp`, sign: dir }
  return { text: `${s}${abs1(diff)} days`, sign: dir }
}

export interface TileModel {
  label: string
  value: string
  unit?: string
  delta?: { text: string; direction: 'up' | 'down' | 'flat'; tone: Tone; previous: string }
}

/** One "How did the period go?" tile; the tone follows the "better" direction. */
export function buildTile(
  label: string, format: TileFormat, better: 'up' | 'down' | 'neutral',
  current: number | null, previous: number | null, previousLabel: string,
): TileModel {
  const value = current === null ? '—' : formatValue(current, format)
  const unit = current === null ? undefined : format === 'percent' ? '%' : format === 'days' ? 'days' : undefined
  if (current === null || previous === null) return { label, value, unit }
  const c = formatChange(current, previous, format)
  const tone: Tone = c.sign === 0 || better === 'neutral' ? 'neutral' : (c.sign > 0) === (better === 'up') ? 'success' : 'danger'
  return {
    label, value, unit,
    delta: {
      text: c.text,
      direction: c.sign > 0 ? 'up' : c.sign < 0 ? 'down' : 'flat',
      tone,
      previous: `${previousLabel}: ${formatValue(previous, format)}${format === 'percent' ? '%' : format === 'days' ? ' days' : ''}`,
    },
  }
}
