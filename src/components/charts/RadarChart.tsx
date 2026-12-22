'use client'

import { chartColor, niceScale } from '@mdesign-solutions/ui'
import { ChartFrame, ChartKeyList, usePlotWidth } from './ChartFrame'

export interface RadarSeries { name: string; values: Array<number | null>; colorIndex?: number }

/**
 * Lines-only radar: one spoke per category (3 to 12), one closed outline per series on a web of value rings.
 * Missing values sit at the centre.
 */
export function RadarChart({ title, description, hideTitle, categories, series, formatValue = String }: {
  title: string
  description?: string
  hideTitle?: boolean
  categories: string[]
  series: RadarSeries[]
  formatValue?: (v: number) => string
}) {
  const [plotRef, plotWidth] = usePlotWidth(480)
  const n = categories.length
  const width = Math.min(Math.max(plotWidth, 280), 480)
  const height = Math.round(width * 0.78)
  const cx = width / 2, cy = height / 2
  const R = Math.min(cx - 70, cy - 28)
  const max = Math.max(1, ...series.flatMap(s => s.values.map(v => v ?? 0)))
  const { hi, ticks } = niceScale(0, max)
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const point = (i: number, v: number) => [cx + Math.cos(angle(i)) * (R * v) / hi, cy + Math.sin(angle(i)) * (R * v) / hi] as const
  const ring = (v: number) => categories.map((_, i) => point(i, v).map(x => x.toFixed(1)).join(',')).join(' ')
  const color = (s: RadarSeries, i: number) => chartColor(s.colorIndex ?? i)

  return (
    <ChartFrame
      title={title}
      description={description}
      hideTitle={hideTitle}
      plotRef={plotRef}
      legend={series.length > 1 ? <ChartKeyList items={series.map((s, i) => ({ label: s.name, color: color(s, i), line: true }))} /> : undefined}
      tableHead={['Category', ...series.map(s => s.name)]}
      tableRows={categories.map((c, i) => [c, ...series.map(s => (s.values[i] === null ? '—' : formatValue(s.values[i]!)))])}
    >
      <svg className="md-chart__svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {ticks.filter(t => t > 0).map(t => <polygon key={t} points={ring(t)} fill="none" className="md-chart__grid" />)}
        {categories.map((_, i) => {
          const [x, y] = point(i, hi)
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} className="md-chart__grid" />
        })}
        {/* The outermost value would sit on the top category's name. */}
        {ticks.filter(t => t > 0 && t < hi).map(t => (
          <text key={t} x={cx + 4} y={cy - (R * t) / hi - 3} className="md-chart__cat" style={{ fontSize: 11 }}>{formatValue(t)}</text>
        ))}
        {categories.map((c, i) => {
          const a = angle(i)
          const x = cx + Math.cos(a) * (R + 12), y = cy + Math.sin(a) * (R + 12)
          const anchor = Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end'
          const dy = Math.sin(a) > 0.6 ? 10 : Math.sin(a) < -0.6 ? -2 : 4
          return <text key={c} x={x} y={y + dy} textAnchor={anchor} className="md-chart__cat">{c.length > 18 ? `${c.slice(0, 17)}…` : c}</text>
        })}
        <g className="md-chart__marks">
          {series.map((s, si) => (
            <g key={s.name}>
              <polygon points={s.values.map((v, i) => point(i, v ?? 0).map(x => x.toFixed(1)).join(',')).join(' ')}
                className="md-chart__line" style={{ stroke: color(s, si) }} />
              {s.values.map((v, i) => {
                const [x, y] = point(i, v ?? 0)
                return (
                  <circle key={i} cx={x} cy={y} r={3.5} className="md-chart__dot" style={{ fill: color(s, si) }}>
                    <title>{`${s.name}, ${categories[i]}: ${v === null ? '—' : formatValue(v)}`}</title>
                  </circle>
                )
              })}
            </g>
          ))}
        </g>
      </svg>
    </ChartFrame>
  )
}
