'use client'

/**
 * Tickets received per week, in two panels on one week axis:
 * top, every ticket as a column with the 4-week average (line) and the period average (dashed);
 * bottom, Category 2 and 3 only (stacked), with the quiet run shaded.
 * Partial weeks are drawn lighter.
 *
 * Interaction (as the Trends charts): hover or touch a week, or focus the chart and use the arrow keys
 * (Home / End), to highlight it and read its figures in a tooltip, announced to screen readers; Escape hides it.
 * With `onOpen`, a click or Enter opens that week. `hidden` series (legend toggles) are not drawn.
 */
import type { KeyboardEvent, PointerEvent } from 'react'
import { useRef } from 'react'
import { Tooltip, speak, useActiveIndex, type Tip } from '@/app/(app)/dashboard/trends/TrendsCharts'
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import type { PerfWeek } from '../types'
import { CATEGORY_COLORS, dayMonth, extremes, rollingAverage, sundayOf, type QuietRun } from './findings'

export type SeriesName = 'Tickets' | '4-week average' | 'Category 2' | 'Category 3'

export const TICKETS_COLOR = 'var(--chart-1)'
export const CAT2_COLOR = CATEGORY_COLORS.CATEGORY_2
export const CAT3_COLOR = CATEGORY_COLORS.CATEGORY_3
export const AVERAGE_COLOR = 'var(--chart-2)'

const W = 1100
const LEFT = 40
const RIGHT = 12
const TOP_Y0 = 40
const TOP_Y1 = 240
const BOT_Y0 = 290
const BOT_Y1 = 362
const AXIS_Y = 384
const H = 396
const PLOT_W = W - LEFT - RIGHT

/** A round axis top and step with three to five gridlines. */
export function niceAxis(max: number): { max: number; step: number } {
  if (max <= 0) return { max: 1, step: 1 }
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]
  const step = steps.find(st => Math.ceil(max / st) <= 4) ?? Math.ceil(max / 4)
  return { max: Math.ceil(max / step) * step, step }
}

const AX = { font: '600 12px/16px var(--font-text)', fill: 'var(--ink-muted)' } as const
const AXS = { font: '700 12px/16px var(--font-text)', fill: 'var(--ink)' } as const

const KEY_HINT = 'Use the arrow keys to read each week.'

export default function WeeklyChart({ weeks, average, quiet, ariaLabel, hidden = [], onOpen }: {
  weeks: PerfWeek[]
  /** The period's tickets per week (dashed line). */
  average: number
  quiet: QuietRun | null
  ariaLabel: string
  hidden?: SeriesName[]
  /** Open a week (the ticket list); a click or Enter on the active week. */
  onOpen?: (w: PerfWeek) => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const n = weeks.length
  const { active, setActive, onKeyDown } = useActiveIndex(n)
  const show = (s: SeriesName) => !hidden.includes(s)
  const slot = PLOT_W / Math.max(1, n)
  const barW = Math.max(2, Math.min(22, slot * 0.64))
  const cx = (i: number) => LEFT + slot * (i + 0.5)

  const top = niceAxis(Math.max(average, ...weeks.map(w => w.total)))
  const yTop = (v: number) => TOP_Y1 - (v / top.max) * (TOP_Y1 - TOP_Y0)
  const bot = niceAxis(Math.max(1, ...weeks.map(w => w.cat2 + w.cat3)))
  const yBot = (v: number) => BOT_Y1 - (v / bot.max) * (BOT_Y1 - BOT_Y0)
  const botTicks = bot.max / bot.step > 2 ? [0, bot.max] : Array.from({ length: bot.max / bot.step + 1 }, (_, i) => i * bot.step)

  const rolling = rollingAverage(weeks)
  const path = rolling
    .map((v, i) => (v == null ? null : `${cx(i).toFixed(1)},${yTop(v).toFixed(1)}`))
    .reduce<string[]>((segs, p, i) => {
      if (p == null) return segs
      if (i === 0 || rolling[i - 1] == null) segs.push(`M${p}`)
      else segs[segs.length - 1] += ` L${p}`
      return segs
    }, [])
    .join(' ')

  const ex = extremes(weeks)
  const marked = new Set(ex ? [ex.peak, ex.low] : [])

  // Week labels: about every 50px, always on week 1 of a year; the year on the first label and on week 1 when the axis spans years.
  const spansYears = n > 0 && weeks[0].year !== weeks[n - 1].year
  const every = Math.max(1, Math.ceil(64 / slot))
  const label = (w: PerfWeek, i: number) => (spansYears && (i === 0 || w.week === 1) ? `W${w.week} '${String(w.year).slice(2)}` : `W${w.week}`)

  /** The week under the pointer. */
  const onPointerMove = (e: PointerEvent) => {
    const svg = ref.current
    if (!svg || n === 0) return
    const box = svg.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    setActive(Math.max(0, Math.min(n - 1, Math.floor((px - LEFT) / slot))))
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && active != null && onOpen) { e.preventDefault(); onOpen(weeks[active]); return }
    onKeyDown(e)
  }

  const aw = active == null ? null : weeks[active]
  const diff = aw ? aw.total - average : 0
  const tip: Tip | null = aw == null || active == null ? null : {
    title: `Week ${aw.week}: ${dayMonth(aw.monday)} – ${dayMonth(sundayOf(aw))} ${aw.year}${aw.partial ? ' (partial)' : ''}`,
    rows: [
      ...(show('Tickets') ? [{ label: 'Tickets', value: fmtN(aw.total), color: TICKETS_COLOR }] : []),
      ...(show('4-week average') && rolling[active] != null ? [{ label: '4-week average', value: fmtNum(rolling[active]!), color: AVERAGE_COLOR }] : []),
      { label: 'Category 1', value: fmtN(aw.cat1), color: CATEGORY_COLORS.CATEGORY_1 },
      ...(show('Category 2') ? [{ label: 'Category 2', value: fmtN(aw.cat2), color: CAT2_COLOR }] : []),
      ...(show('Category 3') ? [{ label: 'Category 3', value: fmtN(aw.cat3), color: CAT3_COLOR }] : []),
      ...(aw.other > 0 ? [{ label: 'No category', value: fmtN(aw.other), color: 'var(--ink-muted)' }] : []),
    ],
    note: [
      aw.partial ? 'Partial week' : Math.round(diff) === 0 ? 'At the average' : `${fmtNum(Math.abs(diff))} ${diff > 0 ? 'above' : 'below'} the average`,
      onOpen ? 'Click to open these tickets' : null,
    ].filter(Boolean).join(' · '),
  }
  const dim = (i: number) => (active != null && i !== active ? 0.45 : 1)

  return (
    <div
      className="tf-ichart"
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel} ${KEY_HINT}${onOpen ? ' Press Enter to open the week’s tickets.' : ''}`}
      onKeyDown={onKey}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      onClick={() => { if (active != null && onOpen) onOpen(weeks[active]) }}
      style={{ position: 'relative', outline: 'none', touchAction: 'pan-y', cursor: onOpen ? 'pointer' : 'default' }}
    >
    <svg ref={ref} className="tf-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {active != null && (
        <rect x={LEFT + slot * active} y={TOP_Y0 - 10} width={slot} height={AXIS_Y - TOP_Y0 + 16} rx={3} fill="var(--surface-100)" />
      )}
      {/* ── Top panel: all tickets ── */}
      <text x={LEFT} y={TOP_Y0 - 22} style={{ ...AX, fill: 'var(--ink)' }}>All tickets</text>
      {Array.from({ length: top.max / top.step + 1 }, (_, i) => i * top.step).map(v => (
        <g key={`t${v}`}>
          <line x1={LEFT} x2={W - RIGHT} y1={yTop(v)} y2={yTop(v)} stroke={v === 0 ? 'var(--line-strong)' : 'var(--line)'} />
          <text x={LEFT - 8} y={yTop(v) + 4} textAnchor="end" style={AX}>{fmtN(v)}</text>
        </g>
      ))}
      {show('Tickets') && weeks.map((w, i) => (
        <rect key={`b${i}`} x={cx(i) - barW / 2} y={yTop(w.total)} width={barW} height={TOP_Y1 - yTop(w.total)} rx={2}
          fill={TICKETS_COLOR} opacity={(w.partial ? 0.3 : 1) * dim(i)} />
      ))}
      {show('Tickets') && weeks.map((w, i) => (marked.has(w) || i === active) && w.total > 0 && (
        <text key={`m${i}`} x={cx(i)} y={yTop(w.total) - 6} textAnchor="middle" style={AXS}>{fmtN(w.total)}</text>
      ))}
      {average > 0 && (
        <g>
          <line x1={LEFT} x2={W - RIGHT} y1={yTop(average)} y2={yTop(average)} stroke="var(--ink-muted)" strokeDasharray="5 4" />
          <text x={W - RIGHT} y={yTop(average) - 6} textAnchor="end" style={AX} paintOrder="stroke" stroke="var(--surface-000)" strokeWidth={4}>
            Average {fmtNum(average)}
          </text>
        </g>
      )}
      {show('4-week average') && path && <path d={path} fill="none" stroke={AVERAGE_COLOR} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
      {show('4-week average') && active != null && rolling[active] != null && (
        <circle cx={cx(active)} cy={yTop(rolling[active]!)} r={5} fill={AVERAGE_COLOR} stroke="var(--surface-000)" strokeWidth={2} />
      )}

      {/* ── Bottom panel: Category 2 and 3 only ── */}
      <text x={LEFT} y={BOT_Y0 - 20} style={{ ...AX, fill: 'var(--ink)' }}>Category 2 and 3 only</text>
      {quiet && (
        <g>
          <rect x={LEFT + slot * quiet.start} y={BOT_Y0 - 8} width={slot * quiet.weeks} height={BOT_Y1 - BOT_Y0 + 8}
            fill="color-mix(in oklab, var(--chart-2) 16%, transparent)" />
          <text x={LEFT + slot * (quiet.start + quiet.weeks / 2)} y={BOT_Y0 + 18} textAnchor="middle" style={AXS}>
            Almost none since week {fmtN(weeks[quiet.start].week)}: {fmtN(quiet.count)} {quiet.count === 1 ? 'ticket' : 'tickets'} in {fmtN(quiet.weeks)} weeks
          </text>
        </g>
      )}
      {botTicks.map(v => (
        <g key={`c${v}`}>
          <line x1={LEFT} x2={W - RIGHT} y1={yBot(v)} y2={yBot(v)} stroke={v === 0 ? 'var(--line-strong)' : 'var(--line)'} />
          <text x={LEFT - 8} y={yBot(v) + 4} textAnchor="end" style={AX}>{fmtN(v)}</text>
        </g>
      ))}
      {weeks.map((w, i) => (
        <g key={`s${i}`} opacity={(w.partial ? 0.35 : 1) * dim(i)}>
          {show('Category 3') && w.cat3 > 0 && <rect x={cx(i) - barW / 2} y={yBot(w.cat3)} width={barW} height={BOT_Y1 - yBot(w.cat3)} fill={CAT3_COLOR} />}
          {show('Category 2') && w.cat2 > 0 && (() => {
            const base = show('Category 3') ? w.cat3 : 0
            return <rect x={cx(i) - barW / 2} y={yBot(base + w.cat2)} width={barW} height={yBot(base) - yBot(base + w.cat2)} fill={CAT2_COLOR} />
          })()}
        </g>
      ))}

      {/* ── Week axis ── */}
      {weeks.map((w, i) => {
        if (i === active) return <text key={`x${i}`} x={cx(i)} y={AXIS_Y} textAnchor="middle" style={AXS}>{label(w, i)}</text>
        // Labels next to the active one step aside.
        const near = active != null && Math.abs(i - active) * slot < 40
        return (i % every === 0 || (spansYears && w.week === 1)) && !near && (
          <text key={`x${i}`} x={cx(i)} y={AXIS_Y} textAnchor="middle" style={AX}>{label(w, i)}</text>
        )
      })}

    </svg>
      {tip && aw && active != null && (
        <Tooltip tip={tip} leftPct={(cx(active) / W) * 100}
          top={`${((show('Tickets') ? yTop(aw.total) : TOP_Y0) / H) * 100}%`} />
      )}
      <div className="sr-only" aria-live="polite">{tip ? speak(tip) : ''}</div>
    </div>
  )
}
