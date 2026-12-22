'use client'

/**
 * The Trends page's charts, drawn to the approved design (trends-reference.html): SVG line charts and
 * CSS column charts. The DS BarChart can't draw the in-progress month as a dashed segment, an average line
 * or a hollow dot.
 *
 * Interaction: hover (or touch) a month to see its values in a tooltip; the chart is focusable and the
 * arrow keys (Home / End) step through the months, announced to screen readers. Escape hides the tooltip.
 * Line charts draw at their real width (measured), so their 12px text never scales with the card.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

type Value = number | null

/** One tooltip: the month and its values. */
export interface Tip {
  title: string
  rows: { label: string; value: string; color?: string }[]
  note?: string | null
}

/** Active month index driven by pointer and keyboard. */
export function useActiveIndex(n: number) {
  const [active, setActive] = useState<number | null>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    if (n === 0) return
    const cur = active ?? n
    const next =
      e.key === 'ArrowRight' ? Math.min(n - 1, active == null ? 0 : cur + 1)
      : e.key === 'ArrowLeft' ? Math.max(0, cur - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : e.key === 'Escape' ? null
      : undefined
    if (next === undefined) return
    e.preventDefault()
    setActive(next)
  }
  return { active, setActive, onKeyDown }
}

/** Tooltip bubble, anchored at (leftPct, top/bottom) of its positioned parent; kept inside the chart near the edges. */
export function Tooltip({ tip, leftPct, top, bottom }: { tip: Tip; leftPct: number; top?: string; bottom?: string }) {
  const align = leftPct < 18 ? ' is-start' : leftPct > 82 ? ' is-end' : ''
  return (
    <div className={`tf-tip${align}${bottom ? ' is-above-anchor' : ''}`} style={{ left: `${leftPct}%`, top, bottom }} aria-hidden="true">
      <div className="label tf-tip__title">{tip.title}</div>
      {tip.rows.map(r => (
        <div key={r.label} className="tf-tip__row">
          <span className="body-sm tf-tip__label">
            {r.color && <span className="tf-tip__swatch" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="data">{r.value}</span>
        </div>
      ))}
      {tip.note && <div className="body-sm tf-tip__note">{tip.note}</div>}
    </div>
  )
}

/** The words a screen reader announces for the active month. */
export const speak = (tip: Tip) => [tip.title, ...tip.rows.map(r => `${r.label} ${r.value}`), tip.note].filter(Boolean).join(', ')

export const KEY_HINT = 'Use the arrow keys to read each month.'

// ─── Line chart ──────────────────────────────────────────────────────────────

export interface LineSeries {
  name: string
  color: string
  values: Value[]
}

interface LineChartProps {
  /** Width used before the chart is measured (server render). */
  width: number
  /** x of the y-axis (and of the first month). */
  left: number
  /** Axis labels ("Jan", "Dec*"). */
  labels: string[]
  /** Tooltip titles ("September 2026"). */
  titles: string[]
  series: LineSeries[]
  /** Names of series the legend has switched off. */
  hidden?: string[]
  yMin: number
  yMax: number
  yStep: number
  yTick: (v: number) => string
  /** Formats a value in the tooltip. */
  format: (v: number) => string
  /** An extra line under the tooltip values for month i. */
  note?: (i: number) => string | null
  /** The last month is in progress: its segment is dashed and (with dots) its dot hollow. */
  partialLast: boolean
  dots?: boolean
  average?: { value: number; label: string }
  /** Points to emphasise: bigger dot and a bold value label under the point. */
  flag?: (v: number) => boolean
  flagLabel?: (v: number) => string
  /** A shaded span of months (indexes, inclusive) with a label at its top. */
  band?: { from: number; to: number; label: string }
  ariaLabel: string
}

const TOP = 20
const BOTTOM = 220
const HEIGHT = 252

/** Show every k-th month label so long series stay readable (12 or fewer, and at least `minGap` px apart). */
export const labelStep = (n: number, plotWidth = Infinity, minGap = 32) =>
  Math.max(1, Math.ceil(n / 12), Math.ceil(n / Math.max(1, Math.floor(plotWidth / minGap))))

const round = (n: number) => Math.round(n * 10) / 10

export function LineChart({
  width, left, labels, titles, series, hidden = [], yMin, yMax, yStep, yTick, format, note, partialLast, dots = false,
  average, flag, flagLabel, band, ariaLabel,
}: LineChartProps) {
  const ref = useRef<SVGSVGElement>(null)
  const [w, setW] = useState(width)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setW(Math.max(280, Math.round(entry.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const right = w - 20
  const n = labels.length
  const { active, setActive, onKeyDown } = useActiveIndex(n)
  const x = (i: number) => round(n <= 1 ? left : left + (i * (right - left)) / (n - 1))
  const y = (v: number) => round(BOTTOM - ((v - yMin) / (yMax - yMin)) * (BOTTOM - TOP))
  const ticks: number[] = []
  for (let v = yMax; v >= yMin - 1e-9; v -= yStep) ticks.push(round(v))
  const step = labelStep(n, right - left)
  const last = n - 1
  const shown = series.filter(s => !hidden.includes(s.name))

  /** The month nearest the pointer. */
  const onPointerMove = (e: PointerEvent) => {
    const svg = ref.current
    if (!svg || n === 0) return
    const box = svg.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * w
    setActive(n === 1 ? 0 : Math.max(0, Math.min(last, Math.round(((px - left) / (right - left)) * last))))
  }

  const tip: Tip | null = active == null ? null : {
    title: titles[active],
    rows: shown.map(s => ({
      label: s.name,
      value: s.values[active] == null ? 'No data' : format(s.values[active] as number),
      color: shown.length > 1 ? s.color : undefined,
    })),
    note: note?.(active) ?? null,
  }
  const activeValues = active == null ? [] : shown.map(s => s.values[active]).filter((v): v is number => v != null)
  const tipTop = activeValues.length ? Math.min(...activeValues.map(y)) : TOP

  return (
    <div
      className="tf-ichart"
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel} ${KEY_HINT}`}
      onKeyDown={onKeyDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
    >
      <svg ref={ref} viewBox={`0 0 ${w} ${HEIGHT}`} className="tf-chart" role="img" aria-label={ariaLabel}>
        {band && n > 1 && (() => {
          const half = (right - left) / (n - 1) / 2
          const x1 = Math.max(left, x(band.from) - half)
          const x2 = Math.min(right, x(band.to) + half)
          return (
            <g>
              <rect x={x1} y={TOP} width={x2 - x1} height={BOTTOM - TOP} fill="var(--status-partly-subtle)" />
              <text className="tf-chart__axs" x={(x1 + x2) / 2} y={TOP + 14} textAnchor="middle">{band.label}</text>
            </g>
          )
        })()}
        <g stroke="var(--line)" strokeWidth={1}>
          {ticks.map(v => (
            <line key={v} x1={left} y1={y(v)} x2={right} y2={y(v)} stroke={v === yMin ? 'var(--line-strong)' : undefined} />
          ))}
        </g>
        <g className="tf-chart__ax" textAnchor="end">
          {ticks.map(v => <text key={v} x={left - 10} y={y(v) + 4}>{yTick(v)}</text>)}
        </g>
        {average && (
          <>
            <line x1={left} y1={y(average.value)} x2={right} y2={y(average.value)} stroke="var(--ink-muted)" strokeWidth={1.5} strokeDasharray="4 4" />
            <text className="tf-chart__ax" x={left + 4} y={y(average.value) + 15}>{average.label}</text>
          </>
        )}
        {active != null && <line x1={x(active)} y1={TOP} x2={x(active)} y2={BOTTOM} stroke="var(--line-strong)" strokeWidth={1} />}
        {shown.map(s => {
          const runs: string[][] = []
          let run: string[] = []
          // Solid runs over the finished months; a break wherever a month has no value.
          s.values.forEach((v, i) => {
            if (v == null || (partialLast && i === last)) {
              if (run.length) runs.push(run)
              run = []
              return
            }
            run.push(`${x(i)},${y(v)}`)
          })
          if (run.length) runs.push(run)
          const prev = s.values[last - 1]
          const cur = s.values[last]
          const av = active == null ? null : s.values[active]
          return (
            <g key={s.name}>
              {runs.filter(r => r.length > 1).map((r, k) => (
                <polyline key={k} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" points={r.join(' ')} />
              ))}
              {partialLast && n > 1 && prev != null && cur != null && (
                <polyline fill="none" stroke={s.color} strokeWidth={2.5} strokeDasharray="5 4" points={`${x(last - 1)},${y(prev)} ${x(last)},${y(cur)}`} />
              )}
              {dots && s.values.map((v, i) => {
                if (v == null) return null
                if (partialLast && i === last) {
                  return <circle key={i} cx={x(i)} cy={y(v)} r={4} fill="var(--surface-000)" stroke={s.color} strokeWidth={2} />
                }
                return <circle key={i} cx={x(i)} cy={y(v)} r={flag?.(v) ? 5 : 4} fill={s.color} />
              })}
              {flag && flagLabel && s.values.map((v, i) =>
                v != null && flag(v) && !(partialLast && i === last)
                  ? <text key={i} className="tf-chart__axs" x={x(i)} y={y(v) + 24} textAnchor="middle">{flagLabel(v)}</text>
                  : null,
              )}
              {active != null && av != null && (
                <circle cx={x(active)} cy={y(av)} r={6} fill={s.color} stroke="var(--surface-000)" strokeWidth={2} />
              )}
            </g>
          )
        })}
        <g className="tf-chart__ax" textAnchor="middle">
          {labels.map((l, i) => (i % step === 0 || i === last || i === active ? (
            <text key={i} x={x(i)} y={244} className={i === active ? 'tf-chart__axs' : undefined}>{l}</text>
          ) : null))}
        </g>
      </svg>
      {tip && active != null && <Tooltip tip={tip} leftPct={(x(active) / w) * 100} top={`${(tipTop / HEIGHT) * 100}%`} />}
      <div className="sr-only" aria-live="polite">{tip ? speak(tip) : ''}</div>
    </div>
  )
}

/** A round axis maximum and step for counts (pure; lives in format.ts so the PDF can use it too). */
export { countAxis } from './format'

// ─── Column chart ────────────────────────────────────────────────────────────

interface ColumnChartProps {
  values: Value[]
  labels: string[]
  /** Tooltip titles ("September 2026"). */
  titles: string[]
  /** What a value is, in the tooltip ("Open at month end"). */
  valueLabel: (i: number) => string
  format: (v: number) => string
  /** An extra line under the tooltip value for month i. */
  note?: (i: number) => string | null
  /** The value that fills the plot height. */
  scaleMax: number
  /** Column width within its slot, e.g. "70%". */
  barWidth: string
  ariaLabel: string
  /** Optional brackets over the plot: label and the number of months each spans. */
  brackets?: { label: string; span: number }[]
}

export function ColumnChart({ values, labels, titles, valueLabel, format, note, scaleMax, barWidth, ariaLabel, brackets }: ColumnChartProps) {
  const n = values.length
  const step = labelStep(n)
  const { active, setActive, onKeyDown } = useActiveIndex(n)
  const pct = (v: number) => Math.min(100, (v / (scaleMax || 1)) * 100)
  const av = active == null ? null : values[active]
  const tip: Tip | null = active == null ? null : {
    title: titles[active],
    rows: [{ label: valueLabel(active), value: av == null ? 'No data' : format(av) }],
    note: note?.(active) ?? null,
  }

  return (
    <div
      className={`tf-cols tf-ichart${active != null ? ' is-active' : ''}`}
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel} ${KEY_HINT}`}
      onKeyDown={onKeyDown}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
    >
      {brackets && (
        <div className="tf-cols__brackets" style={{ gridTemplateColumns: brackets.map(b => `minmax(0, ${b.span}fr)`).join(' ') }} aria-hidden="true">
          {brackets.map(b => <div key={b.label} className="caption tf-cols__bracket">{b.label}</div>)}
        </div>
      )}
      <div className="tf-cols__plot" role="img" aria-label={ariaLabel}>
        {values.map((v, i) => (
          <div key={i} className={`tf-cols__col${i === active ? ' is-active' : ''}`} onPointerEnter={() => setActive(i)}>
            <span className="caption" style={{ color: i === n - 1 || i === active ? 'var(--ink)' : 'var(--ink-muted)' }}>{v == null ? '—' : format(v)}</span>
            {v != null && <div className="tf-cols__bar" style={{ width: barWidth, height: `${pct(v)}%` }} />}
          </div>
        ))}
        {tip && active != null && (
          <Tooltip tip={tip} leftPct={((active + 0.5) / n) * 100} bottom={`calc(${av == null ? 0 : pct(av)}% + 28px)`} />
        )}
      </div>
      <div className="caption tf-cols__labels" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-hidden="true">
        {labels.map((l, i) => (
          <span key={i} className={i === active ? 'tf-cols__label is-active' : undefined}>{i % step === 0 || i === n - 1 || i === active ? l : ''}</span>
        ))}
      </div>
      <div className="sr-only" aria-live="polite">{tip ? speak(tip) : ''}</div>
    </div>
  )
}

/** Legend entry: a short line in the series colour. With `onToggle`, a button that shows or hides the series. */
export function LegendItem({ color, children, pressed, onToggle }: { color: string; children: ReactNode; pressed?: boolean; onToggle?: () => void }) {
  const swatch = <span className="tf-legend__swatch" style={{ background: color }} aria-hidden="true" />
  if (!onToggle) return <span className="caption tf-legend__item">{swatch}{children}</span>
  return (
    <button type="button" className={`caption tf-legend__item tf-legend__toggle${pressed ? '' : ' is-off'}`} aria-pressed={pressed} onClick={onToggle}>
      {swatch}{children}
    </button>
  )
}
