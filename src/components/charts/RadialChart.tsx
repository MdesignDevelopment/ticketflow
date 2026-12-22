'use client'

import { chartColor, niceScale } from '@mdesign-solutions/ui'
import { ChartFrame } from './ChartFrame'

/**
 * Radial bars with labels: one three-quarter ring per category (largest outside), its arc the share of the scale's
 * maximum. The rings leave the top-left quarter open for each category's name and value, at the start of its ring.
 * Up to 6 rings (5 categories and Other).
 */
export function RadialChart({ title, description, hideTitle, data, max, formatValue = String }: {
  title: string
  description?: string
  hideTitle?: boolean
  data: Array<{ label: string; value: number | null }>
  /** Full circle. Default: a round number above the largest value. */
  max?: number
  formatValue?: (v: number) => string
}) {
  const n = data.length
  const ringW = 16, gap = 8, inner = 36
  const outer = inner + n * (ringW + gap)
  const size = outer * 2 + 8
  const c = size / 2
  const full = max ?? niceScale(0, Math.max(1, ...data.map(d => d.value ?? 0))).hi
  const SWEEP = 1.5 * Math.PI
  /** From the top, clockwise, `frac` of three quarters of the circle. */
  const arc = (r: number, frac: number) => {
    const f = Math.min(Math.max(frac, 0), 1)
    const a = -Math.PI / 2 + f * SWEEP
    const x = c + r * Math.cos(a), y = c + r * Math.sin(a)
    return `M ${c} ${c - r} A ${r} ${r} 0 ${f * SWEEP > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`
  }

  return (
    <ChartFrame
      title={title}
      description={description}
      hideTitle={hideTitle}
      tableHead={['Category', 'Value']}
      tableRows={data.map(d => [d.label, d.value === null ? '—' : formatValue(d.value)])}
    >
      <svg className="md-chart__svg" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ maxWidth: '100%', height: 'auto' }}>
        {data.map((d, i) => {
          const r = outer - ringW / 2 - i * (ringW + gap)
          return (
            <g key={d.label}>
              <path d={arc(r, 1)} fill="none" stroke="var(--surface-200)" strokeWidth={ringW} strokeLinecap="round" />
              {d.value !== null && d.value > 0 && (
                <path d={arc(r, d.value / full)} fill="none" stroke={chartColor(i)} strokeWidth={ringW} strokeLinecap="round" className="md-chart__marks">
                  <title>{`${d.label}: ${formatValue(d.value)}`}</title>
                </path>
              )}
              <text x={c - 8} y={c - r + 4} textAnchor="end" className="md-chart__endlabel">
                {`${d.label.length > 22 ? `${d.label.slice(0, 21)}…` : d.label} · ${d.value === null ? '—' : formatValue(d.value)}`}
              </text>
            </g>
          )
        })}
      </svg>
    </ChartFrame>
  )
}
