/**
 * The Trends page's charts drawn for print (src/app/(app)/dashboard/trends/TrendsCharts.tsx is the screen version):
 * a month line chart (in-progress month dashed and hollow, optional average line and flagged points) and a month
 * column chart (value above each column, optional brackets over two phases). Series colours: chart-1…5 in order.
 */
import React from 'react'
import { Circle, Line, Path, Rect, Svg, Text as SvgText, View, Text } from '@react-pdf/renderer'
import { C, FONT, pdfText } from './theme'

type Value = number | null

const AXIS = { fontFamily: FONT.mono, fontSize: 6, fill: C.inkMuted }
const LABEL = { fontFamily: FONT.regular, fontSize: 6.5, fill: C.inkMuted }

/** Show every k-th month label so they stay at least `minGap` pt apart; the last is always shown. */
const labelStep = (n: number, plotWidth: number, minGap = 26) => Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotWidth / minGap))))

export interface MonthSeries { name: string; color: string; values: Value[] }

export function MonthLineChart({
  width, height = 170, labels, series, yMin, yMax, yStep, yTick, partialLast, dots, average, flag, flagLabel,
}: {
  width: number
  height?: number
  labels: string[]
  series: MonthSeries[]
  yMin: number
  yMax: number
  yStep: number
  yTick: (v: number) => string
  /** The last month is in progress: its segment is dashed and its dot hollow. */
  partialLast: boolean
  dots?: boolean
  average?: { value: number; label: string }
  flag?: (v: number) => boolean
  flagLabel?: (v: number) => string
}) {
  const left = 30, right = width - 10, top = 10, bottom = height - 18
  const n = labels.length
  const last = n - 1
  const x = (i: number) => (n <= 1 ? left : left + (i * (right - left)) / (n - 1))
  const y = (v: number) => bottom - ((v - yMin) / (yMax - yMin || 1)) * (bottom - top)
  const ticks: number[] = []
  for (let v = yMax; v >= yMin - 1e-9; v -= yStep) ticks.push(Math.round(v * 10) / 10)
  const step = labelStep(n, right - left)
  const pts = (arr: [number, number][]) => arr.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(2)} ${b.toFixed(2)}`).join(' ')

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {ticks.map(v => (
        <React.Fragment key={v}>
          <Line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v === yMin ? C.lineStrong : C.line} strokeWidth={v === yMin ? 0.8 : 0.5} />
          <SvgText x={left - 5} y={y(v) + 2} textAnchor="end" style={AXIS}>{yTick(v)}</SvgText>
        </React.Fragment>
      ))}
      {average && (
        <>
          <Line x1={left} x2={right} y1={y(average.value)} y2={y(average.value)} stroke={C.inkMuted} strokeWidth={1} strokeDasharray="3 3" />
          <SvgText x={left + 3} y={y(average.value) + 9} style={LABEL}>{pdfText(average.label)}</SvgText>
        </>
      )}
      {series.map(s => {
        // Solid runs over the finished months; a break wherever a month has no value.
        const runs: [number, number][][] = []
        let run: [number, number][] = []
        s.values.forEach((v, i) => {
          if (v == null || (partialLast && i === last)) { if (run.length) runs.push(run); run = []; return }
          run.push([x(i), y(v)])
        })
        if (run.length) runs.push(run)
        const prev = s.values[last - 1], cur = s.values[last]
        return (
          <React.Fragment key={s.name}>
            {runs.filter(r => r.length > 1).map((r, k) => <Path key={k} d={pts(r)} stroke={s.color} strokeWidth={1.8} fill="none" />)}
            {partialLast && n > 1 && prev != null && cur != null && (
              <Path d={pts([[x(last - 1), y(prev)], [x(last), y(cur)]])} stroke={s.color} strokeWidth={1.8} strokeDasharray="3.5 3" fill="none" />
            )}
            {dots && s.values.map((v, i) => {
              if (v == null) return null
              if (partialLast && i === last) return <Circle key={i} cx={x(i)} cy={y(v)} r={2.6} fill={C.surface000} stroke={s.color} strokeWidth={1.3} />
              return <Circle key={i} cx={x(i)} cy={y(v)} r={flag?.(v) ? 3.2 : 2.6} fill={s.color} />
            })}
            {flag && flagLabel && s.values.map((v, i) => (v != null && flag(v) && !(partialLast && i === last)
              ? <SvgText key={`f${i}`} x={x(i)} y={y(v) + 11} textAnchor="middle" style={{ ...LABEL, fontFamily: FONT.bold, fill: C.ink }}>{flagLabel(v)}</SvgText>
              : null))}
          </React.Fragment>
        )
      })}
      {labels.map((l, i) => (i % step === 0 || i === last ? (
        <SvgText key={i} x={x(i)} y={height - 5} textAnchor="middle" style={LABEL}>{l}</SvgText>
      ) : null))}
    </Svg>
  )
}

export function MonthColumnChart({
  width, height = 150, values, labels, format, scaleMax, barFrac = 0.7, brackets,
}: {
  width: number
  height?: number
  values: Value[]
  labels: string[]
  format: (v: number) => string
  /** The value that fills the plot height. */
  scaleMax: number
  /** Column width within its slot (0–1). */
  barFrac?: number
  /** Brackets over the plot: label and the number of months each spans. */
  brackets?: { label: string; span: number }[]
}) {
  const n = values.length
  const bracketH = brackets ? 16 : 0
  const top = bracketH + 10, bottom = height - 16
  const slot = n ? width / n : 0
  const barW = slot * barFrac
  const h = (v: number) => Math.min(1, v / (scaleMax || 1)) * (bottom - top)
  const step = labelStep(n, width)
  let bx = 0
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {brackets?.map(b => {
        const x0 = bx * slot + 2, x1 = (bx + b.span) * slot - 2
        bx += b.span
        return (
          <React.Fragment key={b.label}>
            <Path d={`M${x0} ${bracketH - 2} L${x0} ${bracketH - 6} L${x1} ${bracketH - 6} L${x1} ${bracketH - 2}`} stroke={C.lineStrong} strokeWidth={0.7} fill="none" />
            <SvgText x={(x0 + x1) / 2} y={bracketH - 9} textAnchor="middle" style={{ ...LABEL, fill: C.ink }}>{pdfText(b.label)}</SvgText>
          </React.Fragment>
        )
      })}
      <Line x1={0} x2={width} y1={bottom} y2={bottom} stroke={C.lineStrong} strokeWidth={0.8} />
      {values.map((v, i) => {
        const cx = (i + 0.5) * slot
        const lastOne = i === n - 1
        return (
          <React.Fragment key={i}>
            {v != null && v > 0 && <Rect x={cx - barW / 2} y={bottom - h(v)} width={barW} height={h(v)} fill={C.chart[0]} />}
            <SvgText x={cx} y={(v == null ? bottom : bottom - h(v)) - 3} textAnchor="middle" style={{ ...AXIS, fill: lastOne ? C.ink : C.inkMuted, fontFamily: lastOne ? FONT.monoBold : FONT.mono }}>
              {v == null ? '—' : format(v)}
            </SvgText>
          </React.Fragment>
        )
      })}
      {labels.map((l, i) => (i % step === 0 || i === n - 1 ? (
        <SvgText key={i} x={(i + 0.5) * slot} y={height - 5} textAnchor="middle" style={LABEL}>{l}</SvgText>
      ) : null))}
    </Svg>
  )
}

/** A legend entry: a short line (line charts) in the series colour. */
export function LegendLine({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
      <View style={{ width: 12, height: 2, borderRadius: 1, backgroundColor: color }} />
      <Text style={{ fontFamily: FONT.regular, fontSize: 7.5, color: C.inkMuted, marginLeft: 4 }}>{label}</Text>
    </View>
  )
}

/** A table bar cell: an 6pt track with its fill, the value beside it, an optional tick at a reference value (0–100). */
export function BarCell({ pct, scale, width, muted, onTint, tick, value, valueColor, valueBold }: {
  pct: number | null
  scale: number
  width: number
  muted?: boolean
  onTint?: boolean
  tick?: number | null
  value: string
  valueColor?: string
  valueBold?: boolean
}) {
  const valueW = 30
  const track = Math.max(10, width - valueW - 4)
  if (pct == null) return <Text style={{ fontFamily: FONT.mono, fontSize: 8, color: C.inkMuted }}>—</Text>
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Svg width={track} height={8} viewBox={`0 0 ${track} 8`}>
        <Rect x={0} y={1} width={track} height={6} rx={1} fill={onTint ? C.surface000 : C.surface200} />
        <Rect x={0} y={1} width={Math.max(0.5, Math.min(1, pct / (scale || 1)) * track)} height={6} rx={1} fill={muted ? C.inkMuted : C.chart[0]} />
        {tick != null && <Rect x={Math.min(track - 1, (tick / 100) * track) - 0.5} y={0} width={1.2} height={8} fill={C.ink} />}
      </Svg>
      <Text style={{ width: valueW, marginLeft: 4, fontFamily: valueBold ? FONT.monoBold : FONT.mono, fontSize: 7.5, color: valueColor ?? C.ink, textAlign: 'right' }}>{value}</Text>
    </View>
  )
}
