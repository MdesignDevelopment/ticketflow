import React from 'react'
import { Svg, Rect, Line, Path, Circle, Polygon, Text as SvgText, View, Text } from '@react-pdf/renderer'
import { C, FONT } from './theme'
import {
  categoryBands, groupedBars, lineSegments, niceScale, yFor, type PlotBox,
} from './chart-geometry'

const AXIS = { fontFamily: FONT.regular, fontSize: 6.5, fill: C.inkMuted }

function Grid({ box, ticks, max }: { box: PlotBox; ticks: number[]; max: number }) {
  return (
    <>
      {ticks.map(t => {
        const y = yFor(t, max, box)
        return (
          <React.Fragment key={t}>
            <Line x1={box.left} x2={box.left + box.width} y1={y} y2={y} stroke={t === 0 ? C.inkMuted : C.line} strokeWidth={t === 0 ? 0.8 : 0.5} />
            <SvgText x={box.left - 4} y={y + 2.2} textAnchor="end" style={AXIS}>{String(t)}</SvgText>
          </React.Fragment>
        )
      })}
    </>
  )
}

export function Swatch({ color }: { color: string }) {
  return <View style={{ width: 8, height: 8, borderRadius: 1.5, backgroundColor: color }} />
}

export interface WeekChartData {
  labels: string[]
  received: number[]
  solved: number[]
  inPeriod: boolean[]
}

/** Grouped bars: received (chart-1) vs solved (chart-2) per week; the report's weeks sit on a tinted band. */
export function DemandChart({ data, width, height = 170 }: { data: WeekChartData; width: number; height?: number }) {
  const box: PlotBox = { left: 26, top: 18, width: width - 26 - 4, height: height - 18 - 20 }
  const { max, ticks } = niceScale(Math.max(...data.received, ...data.solved, 1))
  const bands = categoryBands(data.labels.length, box)
  const bars = groupedBars([data.received, data.solved], box, max)
  const anyInPeriod = data.inPeriod.some(Boolean)
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {bands.filter(b => data.inPeriod[b.index]).map(b => (
        <Rect key={b.index} x={b.x0 + 1} y={box.top - 2} width={b.x1 - b.x0 - 2} height={box.height + 2} fill={C.surface200} />
      ))}
      <Grid box={box} ticks={ticks} max={max} />
      {bars.map(b => (
        <React.Fragment key={`${b.category}-${b.series}`}>
          <Rect x={b.x} y={b.y} width={b.width} height={b.height} fill={C.chart[b.series]} fillOpacity={anyInPeriod && !data.inPeriod[b.category] ? 0.6 : 1} />
          {b.width >= 6 && <SvgText x={b.x + b.width / 2} y={b.y - 2} textAnchor="middle" style={{ ...AXIS, fill: C.ink }}>{String(b.value)}</SvgText>}
        </React.Fragment>
      ))}
      {bands.filter(b => showAxisLabel(b.index, data.labels.length)).map(b => (
        <SvgText key={b.index} x={b.center} y={box.top + box.height + 11} textAnchor="middle" style={{ ...AXIS, fontFamily: data.inPeriod[b.index] ? FONT.bold : FONT.regular, fill: data.inPeriod[b.index] ? C.ink : C.inkMuted }}>
          {data.labels[b.index]}
        </SvgText>
      ))}
    </Svg>
  )
}

/** Long charts (more than 14 weeks) label every other week, always keeping the last one, so labels don't collide. */
export function showAxisLabel(index: number, count: number): boolean {
  if (count <= 14) return true
  return (count - 1 - index) % 2 === 0
}

export interface BacklogChartData { labels: string[]; values: Array<number | null>; inPeriod: boolean[] }

/** Backlog at each Friday cut-off: a line that breaks at unavailable weeks. */
export function BacklogChart({ data, width, height = 150, format = String }: { data: BacklogChartData; width: number; height?: number; format?: (v: number) => string }) {
  const box: PlotBox = { left: 26, top: 18, width: width - 26 - 10, height: height - 18 - 20 }
  const present = data.values.filter((v): v is number => v !== null)
  const { max, ticks } = niceScale(Math.max(...present, 1))
  const bands = categoryBands(data.labels.length, box)
  const segs = lineSegments(data.values, box, max)
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {bands.filter(b => data.inPeriod[b.index]).map(b => (
        <Rect key={b.index} x={b.x0 + 1} y={box.top - 2} width={b.x1 - b.x0 - 2} height={box.height + 2} fill={C.surface200} />
      ))}
      <Grid box={box} ticks={ticks} max={max} />
      {segs.map((s, i) => s.length > 1 && (
        <Path key={i} d={s.map((p, j) => `${j ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ')} stroke={C.chart[0]} strokeWidth={1.6} fill="none" />
      ))}
      {segs.flat().map(p => (
        <React.Fragment key={p.index}>
          <Circle cx={p.x} cy={p.y} r={2.6} fill={C.surface000} stroke={C.chart[0]} strokeWidth={1.4} />
          <SvgText x={p.x} y={p.y - 5} textAnchor="middle" style={{ ...AXIS, fill: C.ink }}>{format(p.value)}</SvgText>
        </React.Fragment>
      ))}
      {bands.filter(b => showAxisLabel(b.index, data.labels.length)).map(b => (
        <SvgText key={b.index} x={b.center} y={box.top + box.height + 11} textAnchor="middle" style={{ ...AXIS, fontFamily: data.inPeriod[b.index] ? FONT.bold : FONT.regular, fill: data.inPeriod[b.index] ? C.ink : C.inkMuted }}>
          {data.labels[b.index]}
        </SvgText>
      ))}
    </Svg>
  )
}

export interface StackSegment { label: string; value: number; color: string }

/** One horizontal stacked bar (shares of the received tickets) with a legend underneath. */
export function StackedBar({ segments, width }: { segments: StackSegment[]; width: number }) {
  const total = segments.reduce((n, s) => n + s.value, 0)
  const h = 18
  let x = 0
  return (
    <View>
      <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`}>
        <Rect x={0} y={0} width={width} height={h} fill={C.surface200} />
        {total > 0 && segments.filter(s => s.value > 0).map(s => {
          const w = (s.value / total) * width
          const rect = <Rect key={s.label} x={x} y={0} width={w} height={h} fill={s.color} stroke={C.surface000} strokeWidth={1} />
          x += w
          return rect
        })}
      </Svg>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
        {segments.map(s => (
          <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 2 }}>
            <Swatch color={s.color} />
            <Text style={{ fontFamily: FONT.regular, fontSize: 7.5, color: C.inkMuted, marginLeft: 4 }}>{s.label}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/** One series of columns per week (custom charts); the report's weeks sit on a tinted band. */
export function ColumnChart({ labels, values, inPeriod, format, width, height = 160 }: {
  labels: string[]; values: Array<number | null>; inPeriod: boolean[]; format: (v: number) => string; width: number; height?: number
}) {
  const box: PlotBox = { left: 26, top: 18, width: width - 26 - 4, height: height - 18 - 20 }
  const { max, ticks } = niceScale(Math.max(...values.map(v => v ?? 0), 1))
  const bands = categoryBands(labels.length, box)
  const bars = groupedBars([values.map(v => v ?? 0)], box, max, 22)
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {bands.filter(b => inPeriod[b.index]).map(b => (
        <Rect key={b.index} x={b.x0 + 1} y={box.top - 2} width={b.x1 - b.x0 - 2} height={box.height + 2} fill={C.surface200} />
      ))}
      <Grid box={box} ticks={ticks} max={max} />
      {bars.map(b => values[b.category] === null ? null : (
        <React.Fragment key={b.category}>
          <Rect x={b.x} y={b.y} width={b.width} height={b.height} fill={C.chart[0]} />
          <SvgText x={b.x + b.width / 2} y={b.y - 2} textAnchor="middle" style={{ ...AXIS, fill: C.ink }}>{format(b.value)}</SvgText>
        </React.Fragment>
      ))}
      {bands.filter(b => showAxisLabel(b.index, labels.length)).map(b => (
        <SvgText key={b.index} x={b.center} y={box.top + box.height + 11} textAnchor="middle" style={{ ...AXIS, fontFamily: inPeriod[b.index] ? FONT.bold : FONT.regular, fill: inPeriod[b.index] ? C.ink : C.inkMuted }}>
          {labels[b.index]}
        </SvgText>
      ))}
    </Svg>
  )
}

/** Horizontal bars, one per category (custom charts). Built from views so long labels wrap in the document font. */
export function HBarChart({ rows, width, format }: { rows: Array<{ label: string; value: number | null }>; width: number; format: (v: number) => string }) {
  const { max } = niceScale(Math.max(...rows.map(r => r.value ?? 0), 1))
  const labelW = 120, valueW = 48
  const track = Math.max(10, width - labelW - valueW)
  return (
    <View>
      {rows.map(r => (
        <View key={r.label} wrap={false} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          <Text style={{ width: labelW, fontFamily: FONT.regular, fontSize: 8, color: C.ink, paddingRight: 6 }}>{r.label}</Text>
          <Svg width={track} height={10} viewBox={`0 0 ${track} 10`}>
            <Rect x={0} y={0} width={r.value === null ? 0 : Math.max(1, (r.value / max) * track)} height={10} fill={C.chart[0]} />
          </Svg>
          <Text style={{ width: valueW, fontFamily: FONT.bold, fontSize: 8, color: C.ink, textAlign: 'right' }}>{r.value === null ? '—' : format(r.value)}</Text>
        </View>
      ))}
    </View>
  )
}


// ---------------------------------------------------------------- custom chart types

/** Series colour: chart-1…5, then ink-muted for "Other". */
export const seriesColor = (i: number) => C.chart[i] ?? C.inkMuted

export interface PdfSeries { name: string; values: Array<number | null> }

/** A row of keys under a chart (one per series). */
export function SeriesLegend({ series, line }: { series: PdfSeries[]; line?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
      {series.map((s, i) => (
        <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 2 }}>
          {line
            ? <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: seriesColor(i) }} />
            : <Swatch color={seriesColor(i)} />}
          <Text style={{ fontFamily: FONT.regular, fontSize: 7.5, color: C.inkMuted, marginLeft: 4 }}>{s.name}</Text>
        </View>
      ))}
    </View>
  )
}

/** Stacked columns per week (custom charts): each column split into its series, the total above it. */
export function StackedColumnChart({ labels, series, inPeriod, format, width, height = 170 }: {
  labels: string[]; series: PdfSeries[]; inPeriod: boolean[]; format: (v: number) => string; width: number; height?: number
}) {
  const box: PlotBox = { left: 26, top: 18, width: width - 26 - 4, height: height - 18 - 20 }
  const totals = labels.map((_, i) => series.reduce((n, s) => n + (s.values[i] ?? 0), 0))
  const { max, ticks } = niceScale(Math.max(...totals, 1))
  const bands = categoryBands(labels.length, box)
  const barW = Math.min(22, (bands[0] ? bands[0].x1 - bands[0].x0 : 0) * 0.7)
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {bands.filter(b => inPeriod[b.index]).map(b => (
        <Rect key={b.index} x={b.x0 + 1} y={box.top - 2} width={b.x1 - b.x0 - 2} height={box.height + 2} fill={C.surface200} />
      ))}
      <Grid box={box} ticks={ticks} max={max} />
      {bands.map(b => {
        let base = 0
        return (
          <React.Fragment key={b.index}>
            {series.map((s, si) => {
              const v = s.values[b.index] ?? 0
              if (v <= 0) return null
              const y0 = yFor(base, max, box), y1 = yFor(base + v, max, box)
              base += v
              return <Rect key={si} x={b.center - barW / 2} y={y1} width={barW} height={y0 - y1} fill={seriesColor(si)} stroke={C.surface000} strokeWidth={0.5} />
            })}
            {totals[b.index] > 0 && <SvgText x={b.center} y={yFor(totals[b.index], max, box) - 2} textAnchor="middle" style={{ ...AXIS, fill: C.ink }}>{format(totals[b.index])}</SvgText>}
          </React.Fragment>
        )
      })}
      {bands.filter(b => showAxisLabel(b.index, labels.length)).map(b => (
        <SvgText key={b.index} x={b.center} y={box.top + box.height + 11} textAnchor="middle" style={{ ...AXIS, fontFamily: inPeriod[b.index] ? FONT.bold : FONT.regular, fill: inPeriod[b.index] ? C.ink : C.inkMuted }}>
          {labels[b.index]}
        </SvgText>
      ))}
    </Svg>
  )
}

/** Stacked horizontal bars per category (custom charts), with the total at the end of each bar. */
export function StackedHBarChart({ labels, series, format, width }: { labels: string[]; series: PdfSeries[]; format: (v: number) => string; width: number }) {
  const totals = labels.map((_, i) => series.reduce((n, s) => n + (s.values[i] ?? 0), 0))
  const { max } = niceScale(Math.max(...totals, 1))
  const labelW = 120, valueW = 48
  const track = Math.max(10, width - labelW - valueW)
  return (
    <View>
      {labels.map((label, i) => {
        let x = 0
        return (
          <View key={label} wrap={false} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <Text style={{ width: labelW, fontFamily: FONT.regular, fontSize: 8, color: C.ink, paddingRight: 6 }}>{label}</Text>
            <Svg width={track} height={10} viewBox={`0 0 ${track} 10`}>
              {series.map((s, si) => {
                const w = ((s.values[i] ?? 0) / max) * track
                const rect = w > 0 ? <Rect key={si} x={x} y={0} width={w} height={10} fill={seriesColor(si)} stroke={C.surface000} strokeWidth={0.5} /> : null
                x += w
                return rect
              })}
            </Svg>
            <Text style={{ width: valueW, fontFamily: FONT.bold, fontSize: 8, color: C.ink, textAlign: 'right' }}>{format(totals[i])}</Text>
          </View>
        )
      })}
    </View>
  )
}

/** One line (or area) per series across the weeks (custom charts). The y axis starts at zero. */
export function MultiLineChart({ labels, series, inPeriod, area, format, width, height = 160 }: {
  labels: string[]; series: PdfSeries[]; inPeriod: boolean[]; area?: boolean; format: (v: number) => string; width: number; height?: number
}) {
  const box: PlotBox = { left: 26, top: 18, width: width - 26 - 10, height: height - 18 - 20 }
  const { max, ticks } = niceScale(Math.max(...series.flatMap(s => s.values.map(v => v ?? 0)), 1))
  const bands = categoryBands(labels.length, box)
  const single = series.length === 1
  const baseY = box.top + box.height
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {bands.filter(b => inPeriod[b.index]).map(b => (
        <Rect key={b.index} x={b.x0 + 1} y={box.top - 2} width={b.x1 - b.x0 - 2} height={box.height + 2} fill={C.surface200} />
      ))}
      <Grid box={box} ticks={ticks} max={max} />
      {series.map((s, si) => lineSegments(s.values, box, max).map((seg, k) => seg.length > 1 && (
        <React.Fragment key={`${si}-${k}`}>
          {area && <Path d={`M${seg[0].x} ${baseY} ${seg.map(p => `L${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ')} L${seg[seg.length - 1].x} ${baseY} Z`} fill={seriesColor(si)} fillOpacity={0.12} />}
          <Path d={seg.map((p, j) => `${j ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ')} stroke={seriesColor(si)} strokeWidth={1.6} fill="none" />
        </React.Fragment>
      )))}
      {single && lineSegments(series[0].values, box, max).flat().map(p => (
        <React.Fragment key={p.index}>
          <Circle cx={p.x} cy={p.y} r={2.4} fill={C.surface000} stroke={seriesColor(0)} strokeWidth={1.3} />
          <SvgText x={p.x} y={p.y - 5} textAnchor="middle" style={{ ...AXIS, fill: C.ink }}>{format(p.value)}</SvgText>
        </React.Fragment>
      ))}
      {bands.filter(b => showAxisLabel(b.index, labels.length)).map(b => (
        <SvgText key={b.index} x={b.center} y={box.top + box.height + 11} textAnchor="middle" style={{ ...AXIS, fontFamily: inPeriod[b.index] ? FONT.bold : FONT.regular, fill: inPeriod[b.index] ? C.ink : C.inkMuted }}>
          {labels[b.index]}
        </SvgText>
      ))}
    </Svg>
  )
}

/** Lines-only radar (custom charts): one spoke per category, one outline per series. */
export function RadarPdfChart({ labels, series, format, width, height = 230 }: {
  labels: string[]; series: PdfSeries[]; format: (v: number) => string; width: number; height?: number
}) {
  const n = labels.length
  const cx = width / 2, cy = height / 2
  const R = Math.min(cx - 80, cy - 20)
  const { max: hi, ticks } = niceScale(Math.max(...series.flatMap(s => s.values.map(v => v ?? 0)), 1))
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const pt = (i: number, v: number) => [cx + Math.cos(angle(i)) * (R * v) / hi, cy + Math.sin(angle(i)) * (R * v) / hi]
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).map(x => x.toFixed(1)).join(',')).join(' ')
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {ticks.filter(t => t > 0).map(t => <Polygon key={t} points={poly(labels.map(() => t))} fill="none" stroke={C.line} strokeWidth={0.5} />)}
      {labels.map((_, i) => { const [x, y] = pt(i, hi); return <Line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={C.line} strokeWidth={0.5} /> })}
      {ticks.filter(t => t > 0 && t < hi).map(t => <SvgText key={t} x={cx + 3} y={cy - (R * t) / hi - 2} style={AXIS}>{format(t)}</SvgText>)}
      {labels.map((l, i) => {
        const a = angle(i)
        const x = cx + Math.cos(a) * (R + 8), y = cy + Math.sin(a) * (R + 8)
        const anchor = Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end'
        return <SvgText key={l} x={x} y={y + (Math.sin(a) > 0.6 ? 7 : 2.5)} textAnchor={anchor} style={{ ...AXIS, fill: C.ink }}>{l.length > 22 ? `${l.slice(0, 21)}…` : l}</SvgText>
      })}
      {series.map((s, si) => (
        <React.Fragment key={s.name}>
          <Polygon points={poly(s.values.map(v => v ?? 0))} fill="none" stroke={seriesColor(si)} strokeWidth={1.6} />
          {s.values.map((v, i) => { const [x, y] = pt(i, v ?? 0); return <Circle key={i} cx={x} cy={y} r={2.2} fill={seriesColor(si)} /> })}
        </React.Fragment>
      ))}
    </Svg>
  )
}

/** Labelled radial bars (custom charts): one three-quarter ring per category, largest outside, its name and value at the start. */
export function RadialPdfChart({ rows, max, format, size = 220 }: {
  rows: Array<{ label: string; value: number | null }>; max?: number; format: (v: number) => string; size?: number
}) {
  const c = size / 2
  const ringW = 11, gap = 5
  const outer = c - 4
  const full = max ?? niceScale(Math.max(...rows.map(r => r.value ?? 0), 1)).max
  const SWEEP = 1.5 * Math.PI // three-quarter rings: the top-left quarter holds the labels
  const arc = (r: number, frac: number) => {
    const f = Math.min(Math.max(frac, 0), 1)
    const a = -Math.PI / 2 + f * SWEEP
    return `M ${c} ${c - r} A ${r} ${r} 0 ${f * SWEEP > Math.PI ? 1 : 0} 1 ${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`
  }
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {rows.map((row, i) => {
        const r = outer - ringW / 2 - i * (ringW + gap)
        return (
          <React.Fragment key={row.label}>
            <Path d={arc(r, 1)} fill="none" stroke={C.surface200} strokeWidth={ringW} strokeLinecap="round" />
            {row.value !== null && row.value > 0 && <Path d={arc(r, row.value / full)} fill="none" stroke={seriesColor(i)} strokeWidth={ringW} strokeLinecap="round" />}
            <SvgText x={c - 6} y={c - r + 2.5} textAnchor="end" style={{ ...AXIS, fontSize: 7, fill: C.ink }}>
              {`${row.label.length > 20 ? `${row.label.slice(0, 19)}…` : row.label} · ${row.value === null ? '—' : format(row.value)}`}
            </SvgText>
          </React.Fragment>
        )
      })}
    </Svg>
  )
}
