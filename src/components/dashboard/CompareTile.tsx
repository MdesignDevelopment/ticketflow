'use client'

import { Button, IconButton, Stat, Tooltip } from '@mdesign-solutions/ui'
import { useDrilldown } from './Drilldown'

export interface CompareTileProps {
  label: string
  current: number | null
  previous: number | null
  format: 'count' | 'percent' | 'days'
  /** Which direction is good, for the tone of the change. */
  better: 'up' | 'down' | 'neutral'
  /** Words for the previous period, e.g. "last week". */
  previousLabel: string
  hint?: string
  /** Ticket ids behind the current figure; when given, the value opens the drill-down. */
  ticketIds?: string[]
  drilldownTitle?: string
}

const MINUS = '\u2212'
const r1 = (n: number) => Math.round(n * 10) / 10
const sign = (n: number) => (n > 0 ? '+' : n < 0 ? MINUS : '')
const abs1 = (n: number) => String(Math.abs(r1(n)))

function formatValue(n: number, format: CompareTileProps['format']) {
  if (format === 'count') return Math.round(n).toLocaleString('en')
  return r1(n).toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

export function formatChange(cur: number, prev: number, format: CompareTileProps['format']): { text: string; sign: -1 | 0 | 1 } {
  const diff = format === 'count' ? cur - prev : r1(cur - prev)
  if (diff === 0) return { text: 'No change', sign: 0 }
  const s = sign(diff)
  const dir = diff > 0 ? 1 : -1
  if (format === 'count') {
    const pct = prev > 0 ? ` (${sign(diff)}${Math.round((Math.abs(diff) / prev) * 100)}%)` : ''
    return { text: `${s}${Math.abs(diff)}${pct}`, sign: dir }
  }
  if (format === 'percent') return { text: `${s}${abs1(diff)} pp`, sign: dir }
  return { text: `${s}${abs1(diff)} days`, sign: dir }
}

export default function CompareTile({ label, current, previous, format, better, previousLabel, hint, ticketIds, drilldownTitle }: CompareTileProps) {
  const drilldown = useDrilldown()

  const display = current === null ? '—' : formatValue(current, format)
  const unit = current === null ? undefined : format === 'percent' ? '%' : format === 'days' ? 'days' : undefined

  let delta
  if (current !== null && previous !== null) {
    const c = formatChange(current, previous, format)
    const tone = c.sign === 0 || better === 'neutral' ? 'neutral' : (c.sign > 0) === (better === 'up') ? 'success' : 'danger'
    delta = {
      value: c.text,
      direction: c.sign > 0 ? ('up' as const) : c.sign < 0 ? ('down' as const) : ('flat' as const),
      tone: tone as 'success' | 'danger' | 'neutral',
      label: `${previousLabel}: ${formatValue(previous, format)}${format === 'percent' ? '%' : format === 'days' ? ' days' : ''}`,
    }
  }

  const clickable = !!ticketIds && ticketIds.length > 0 && !!drilldown && current !== null
  const value = clickable ? (
    <Button
      variant="ghost"
      aria-label={`Open the ${ticketIds!.length} ticket${ticketIds!.length === 1 ? '' : 's'} behind ${label}`}
      onClick={() => drilldown!.open({ title: drilldownTitle ?? label, ids: ticketIds! })}
    >
      {display}
    </Button>
  ) : display

  return (
    <Stat
      label={
        hint ? (
          <span className="inline-flex items-center gap-1">
            {label}
            <Tooltip content={hint}>
              <IconButton icon="info" label={`About ${label}`} size="sm" />
            </Tooltip>
          </span>
        ) : label
      }
      value={value}
      unit={unit}
      delta={delta}
    />
  )
}
