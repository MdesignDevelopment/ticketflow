'use client'

/**
 * "Open queue, last N weeks": the open count at each Friday cut-off (line, top) above the tickets escalated
 * and returned each week (paired columns, bottom), on one week axis. Same interaction as the Trends charts:
 * hover or the arrow keys show a week in a tooltip, announced to screen readers; Escape hides it.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { KEY_HINT, Tooltip, countAxis, labelStep, speak, useActiveIndex, type Tip } from '@/app/(app)/dashboard/trends/TrendsCharts'
import { fmtN } from '@/app/(app)/dashboard/trends/format'
import type { L2WeekPoint } from '../l2/types'
import { queueAxis, shortDay } from './findings'

const ESC = 'var(--chart-1)'
const RET = 'var(--chart-2)'

// Vertical layout (px in the viewBox).
const T1 = 36
const B1 = 120
const T2 = 172
const B2 = 232
const HEIGHT = 262
const LEFT = 44

const r1 = (n: number) => Math.round(n * 10) / 10
const weekTitle = (w: L2WeekPoint) => `Week of ${shortDay(w.monday)}${w.partial ? ' (so far)' : ''}`

export default function QueueChart({ weeks, ariaLabel }: { weeks: L2WeekPoint[]; ariaLabel: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const [w, setW] = useState(560)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setW(Math.max(300, Math.round(entry.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const n = weeks.length
  const { active, setActive, onKeyDown } = useActiveIndex(n)
  const right = w - 28
  const slot = (right - LEFT) / Math.max(1, n)
  const cx = (i: number) => r1(LEFT + slot * (i + 0.5))

  const opens = weeks.map(x => x.open?.count ?? null)
  const known = opens.filter((v): v is number => v != null)
  const axis = queueAxis(known)
  const y1 = (v: number) => r1(B1 - ((v - axis.min) / (axis.max - axis.min)) * (B1 - T1))
  const ticks1: number[] = []
  for (let v = axis.min; v <= axis.max + 1e-9; v += axis.step) ticks1.push(v)

  const flows = weeks.flatMap(x => [x.escalated?.count ?? 0, x.returned?.count ?? 0])
  const axis2 = countAxis(Math.max(1, ...flows))
  const y2 = (v: number) => r1(B2 - (v / axis2.max) * (B2 - T2))
  const barW = Math.max(3, Math.min(12, slot * 0.3))

  const firstIdx = opens.findIndex(v => v != null)
  const lastIdx = n - 1
  const partialLast = !!weeks[lastIdx]?.partial
  const returns = weeks.map(x => x.returned?.count ?? 0)
  const maxReturned = Math.max(0, ...returns)
  const peak = maxReturned > 0 ? returns.indexOf(maxReturned) : -1

  // Solid runs over finished weeks with data; the in-progress week joins with a dashed segment.
  const runs: string[][] = []
  let run: string[] = []
  opens.forEach((v, i) => {
    if (v == null || (partialLast && i === lastIdx)) {
      if (run.length) runs.push(run)
      run = []
      return
    }
    run.push(`${cx(i)},${y1(v)}`)
  })
  if (run.length) runs.push(run)

  const step = labelStep(n, right - LEFT, 56)
  const onPointerMove = (e: PointerEvent) => {
    const svg = ref.current
    if (!svg || n === 0) return
    const box = svg.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * w
    setActive(Math.max(0, Math.min(lastIdx, Math.floor((px - LEFT) / slot))))
  }

  const aw = active == null ? null : weeks[active]
  const tip: Tip | null = aw == null ? null : {
    title: weekTitle(aw),
    rows: aw.available
      ? [
          { label: aw.partial ? 'Open now' : 'Open at cut-off', value: fmtN(aw.open?.count ?? 0) },
          { label: 'Escalated', value: fmtN(aw.escalated?.count ?? 0), color: ESC },
          { label: 'Returned', value: fmtN(aw.returned?.count ?? 0), color: RET },
        ]
      : [{ label: 'Open at cut-off', value: 'No data' }],
    note: aw.available ? null : 'Before the status history starts',
  }
  const tipY = aw?.open ? y1(aw.open.count) : T1
  const firstV = firstIdx >= 0 ? opens[firstIdx] : null
  const lastV = opens[lastIdx]

  return (
    <div
      className="tf-ichart"
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel} ${KEY_HINT.replace('month', 'week')}`}
      onKeyDown={onKeyDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
    >
      <svg ref={ref} viewBox={`0 0 ${w} ${HEIGHT}`} className="tf-chart" role="img" aria-label={ariaLabel}>
        {/* Top panel: open at cut-off */}
        <text className="tf-chart__ax" x={LEFT} y={T1 - 16}>Open at cut-off</text>
        <g stroke="var(--line)" strokeWidth={1}>
          {ticks1.map(v => <line key={v} x1={LEFT} y1={y1(v)} x2={right} y2={y1(v)} />)}
        </g>
        <g className="tf-chart__ax" textAnchor="end">
          {ticks1.map(v => <text key={v} x={LEFT - 10} y={y1(v) + 4}>{fmtN(v)}</text>)}
        </g>

        {/* Bottom panel: escalated and returned per week */}
        <text className="tf-chart__ax" x={LEFT} y={T2 - 14}>Escalated and returned per week</text>
        <g stroke="var(--line)" strokeWidth={1}>
          <line x1={LEFT} y1={y2(axis2.max)} x2={right} y2={y2(axis2.max)} />
          <line x1={LEFT} y1={B2} x2={right} y2={B2} stroke="var(--line-strong)" />
        </g>
        <g className="tf-chart__ax" textAnchor="end">
          <text x={LEFT - 10} y={y2(axis2.max) + 4}>{fmtN(axis2.max)}</text>
          <text x={LEFT - 10} y={B2 + 4}>0</text>
        </g>

        {active != null && <line x1={cx(active)} y1={T1} x2={cx(active)} y2={B2} stroke="var(--line-strong)" strokeWidth={1} />}

        {weeks.map((wk, i) => {
          const e = wk.escalated?.count ?? 0
          const r = wk.returned?.count ?? 0
          const dim = active != null && active !== i ? 0.4 : 1
          return (
            <g key={wk.id} opacity={dim}>
              {e > 0 && <rect x={cx(i) - barW - 1} y={y2(e)} width={barW} height={B2 - y2(e)} rx={2} fill={ESC} />}
              {r > 0 && <rect x={cx(i) + 1} y={y2(r)} width={barW} height={B2 - y2(r)} rx={2} fill={RET} />}
            </g>
          )
        })}
        {peak >= 0 && (
          <text className="tf-chart__axs" x={cx(peak) + 1 + barW / 2} y={y2(maxReturned) - 6} textAnchor="middle">{`${fmtN(maxReturned)} returned`}</text>
        )}

        {runs.filter(rn => rn.length > 1).map((rn, k) => (
          <polyline key={k} fill="none" stroke={ESC} strokeWidth={2.5} strokeLinejoin="round" points={rn.join(' ')} />
        ))}
        {partialLast && n > 1 && lastV != null && opens[lastIdx - 1] != null && (
          <polyline fill="none" stroke={ESC} strokeWidth={2.5} strokeDasharray="5 4"
            points={`${cx(lastIdx - 1)},${y1(opens[lastIdx - 1] as number)} ${cx(lastIdx)},${y1(lastV)}`} />
        )}
        {firstV != null && (
          <>
            <circle cx={cx(firstIdx)} cy={y1(firstV)} r={4} fill={ESC} />
            <text className="tf-chart__axs" x={cx(firstIdx)} y={y1(firstV) + 20} textAnchor="middle">{fmtN(firstV)}</text>
          </>
        )}
        {lastV != null && lastIdx !== firstIdx && (
          <>
            <circle cx={cx(lastIdx)} cy={y1(lastV)} r={4} fill={partialLast ? 'var(--surface-000)' : ESC} stroke={ESC} strokeWidth={2} />
            <text className="tf-chart__axs" x={cx(lastIdx)} y={y1(lastV) - 10} textAnchor="middle">{fmtN(lastV)}</text>
          </>
        )}
        {aw?.open && (
          <circle cx={cx(active as number)} cy={y1(aw.open.count)} r={6} fill={ESC} stroke="var(--surface-000)" strokeWidth={2} />
        )}

        <g className="tf-chart__ax" textAnchor="middle">
          {weeks.map((wk, i) => ((lastIdx - i) % step === 0 || i === active ? (
            <text key={wk.id} x={cx(i)} y={HEIGHT - 6} className={i === active ? 'tf-chart__axs' : undefined}>
              {`${shortDay(wk.monday)}${wk.partial ? '*' : ''}`}
            </text>
          ) : null))}
        </g>
      </svg>
      {tip && active != null && <Tooltip tip={tip} leftPct={(cx(active) / w) * 100} top={`${(tipY / HEIGHT) * 100}%`} />}
      <div className="sr-only" aria-live="polite">{tip ? speak(tip) : ''}</div>
    </div>
  )
}
