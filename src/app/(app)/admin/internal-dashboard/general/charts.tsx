'use client'

/**
 * The General tab's charts, in SVG with inline styles (they don't hinge on a stylesheet rebuild):
 * a two-point slope per figure, the ticket flow (Sankey), and the backlog forecast (interactive, as the Trends
 * charts: hover or arrow keys read a month, Escape hides the tooltip).
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Tooltip, speak, useActiveIndex, type Tip } from '@/app/(app)/dashboard/trends/TrendsCharts'
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import type { TicketFlow } from './types'
import { HORIZON, type Forecast } from './forecast'
import { SCENARIO_COLORS, monthLong, monthShort, scenarioLabel } from './model'

const AX = { font: '600 12px/16px var(--font-text)', fill: 'var(--ink-muted)' } as const
const AXS = { font: '700 12px/16px var(--font-text)', fill: 'var(--ink)' } as const
const SVG = { display: 'block', width: '100%', height: 'auto', overflow: 'visible' } as const

// ─── Slope: Half-on-half performance ───────────────────────────────────

/** Two values on a 0-based scale: the first in grey, the second in teal, joined by a line. */
export function Slope({ a, b, aLabel, bLabel, format, ariaLabel }: {
  a: number; b: number; aLabel: string; bLabel: string; format: (v: number) => string; ariaLabel: string
}) {
  const W = 300
  const X1 = 72
  const X2 = 238
  const TOP = 14
  const BOT = 84
  const max = Math.max(a, b, 1)
  const y = (v: number) => TOP + (1 - v / max) * (BOT - TOP)
  return (
    <svg viewBox={`0 0 ${W} 112`} role="img" aria-label={ariaLabel} style={SVG}>
      <line x1={X1} x2={X1} y1={TOP - 6} y2={BOT + 6} stroke="var(--line)" strokeWidth={1.5} />
      <line x1={X2} x2={X2} y1={TOP - 6} y2={BOT + 6} stroke="var(--line)" strokeWidth={1.5} />
      <line x1={X1} y1={y(a)} x2={X2} y2={y(b)} stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={X1} cy={y(a)} r={5} fill="var(--ink-muted)" />
      <circle cx={X2} cy={y(b)} r={6} fill="var(--chart-1)" />
      <text x={X1 - 10} y={y(a) + 4} textAnchor="end" style={AX}>{format(a)}</text>
      <text x={X2 + 10} y={y(b) + 4} style={AXS}>{format(b)}</text>
      <text x={X1} y={106} textAnchor="middle" style={AX}>{aLabel}</text>
      <text x={X2} y={106} textAnchor="middle" style={AX}>{bLabel}</text>
    </svg>
  )
}

// ─── Where every ticket is now ───────────────────────────────────────────────

export type FlowKey = 'received' | 'solvedL1' | 'sentL2' | 'openL1' | 'solvedL2' | 'waitingL2'

const NODE: Record<FlowKey, string> = {
  received: 'var(--ink)', solvedL1: 'var(--chart-1)', sentL2: 'var(--chart-2)', openL1: 'var(--ink-muted)',
  solvedL2: 'var(--chart-1)', waitingL2: 'var(--chart-4)',
}
const BAND: Record<Exclude<FlowKey, 'received'>, string> = {
  solvedL1: 'var(--tile-teal-subtle)',
  sentL2: 'color-mix(in oklab, var(--chart-2) 45%, transparent)',
  openL1: 'color-mix(in oklab, var(--ink-muted) 40%, transparent)',
  solvedL2: 'color-mix(in oklab, var(--chart-1) 35%, transparent)',
  waitingL2: 'color-mix(in oklab, var(--chart-4) 45%, transparent)',
}
const FLOW_LABEL: Record<FlowKey, string> = {
  received: 'Received', solvedL1: 'Solved at L1', sentL2: 'Sent to L2', openL1: 'Still open at L1',
  solvedL2: 'Solved by L2', waitingL2: 'Waiting at L2',
}

/** A ribbon from (x1, y1a–y1b) to (x2, y2a–y2b). */
const ribbon = (x1: number, y1a: number, y1b: number, x2: number, y2a: number, y2b: number) => {
  const mx = (x1 + x2) / 2
  return `M${x1},${y1a} C${mx},${y1a} ${mx},${y2a} ${x2},${y2a} L${x2},${y2b} C${mx},${y2b} ${mx},${y1b} ${x1},${y1b} Z`
}

const LABEL = { font: '600 14px/18px var(--font-text)', fill: 'var(--ink)' } as const
const BIG = { font: '700 22px/26px var(--font-text)', fill: 'var(--ink)' } as const

/**
 * Received → solved at L1 / sent to L2 / still open at L1; sent to L2 → solved by L2 / waiting at L2.
 * Labels sit only in clear space; the rest is read by hovering a band or node (or the arrow keys), which
 * highlights it and shows its count and share. With `onOpen`, a click or Enter opens those tickets.
 */
export function FlowChart({ flow, ariaLabel, onOpen }: { flow: TicketFlow; ariaLabel: string; onOpen?: (key: FlowKey) => void }) {
  const W = 1100
  const NW = 14
  const X0 = 150
  const X1 = 520
  const X2 = 880
  const TOP = 12
  const k = 150 / Math.max(1, flow.received)
  const h = (n: number, min = 0) => (n > 0 ? Math.max(min, n * k) : 0)

  // Received: three stacked outflows.
  const r1 = [TOP, TOP + h(flow.solvedL1)]
  const r2 = [r1[1], r1[1] + h(flow.sentL2)]
  const r3 = [r2[1], r2[1] + h(flow.openL1)]
  // Middle column.
  const l1 = [TOP, TOP + h(flow.solvedL1)]
  const l2 = [l1[1] + 16, l1[1] + 16 + h(flow.sentL2, 5)]
  const open = [l2[1] + 16, l2[1] + 16 + h(flow.openL1, 2)]
  // Right column: L2's two outcomes either side of its node, their labels at least 40px apart.
  const hs = h(flow.solvedL2, 4)
  const hw = h(flow.waitingL2, 4)
  const s2top = Math.max(TOP, l2[0] - 24)
  const s2 = [s2top, s2top + hs]
  const gap = Math.max(12, 40 - (hs + hw) / 2)
  const w2 = [s2[1] + gap, s2[1] + gap + hw]
  const split = l2[0] + (flow.sentL2 ? (flow.solvedL2 / flow.sentL2) * (l2[1] - l2[0]) : 0)
  const H = Math.max(r3[1], open[1], w2[1] + 22) + 10
  const pctOf = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0)

  type Part = { key: FlowKey; count: number; note: string; path?: string; node: number[]; nodeX: number; anchor: [number, number] }
  const parts: Part[] = ([
    { key: 'received', count: flow.received, note: 'Tickets received in the period', node: [r1[0], r3[1]], nodeX: X0, anchor: [X0 + NW / 2, r1[0]] },
    { key: 'solvedL1', count: flow.solvedL1, note: `${pctOf(flow.solvedL1, flow.received)}% of all tickets`, path: ribbon(X0 + NW, r1[0], r1[1], X1, l1[0], l1[1]), node: l1, nodeX: X1, anchor: [(X0 + X1) / 2, l1[0]] },
    { key: 'sentL2', count: flow.sentL2, note: `${pctOf(flow.sentL2, flow.received)}% of all tickets`, path: ribbon(X0 + NW, r2[0], r2[1], X1, l2[0], l2[1]), node: l2, nodeX: X1, anchor: [(X0 + X1) / 2, (r2[0] + l2[0]) / 2] },
    { key: 'openL1', count: flow.openL1, note: 'Not resolved and never escalated', path: ribbon(X0 + NW, r3[0], r3[1], X1, open[0], open[1]), node: open, nodeX: X1, anchor: [(X0 + X1) / 2, (r3[0] + open[0]) / 2] },
    { key: 'solvedL2', count: flow.solvedL2, note: `${pctOf(flow.solvedL2, flow.sentL2)}% of escalations`, path: ribbon(X1 + NW, l2[0], split, X2, s2[0], s2[1]), node: s2, nodeX: X2, anchor: [(X1 + X2) / 2, (l2[0] + s2[0]) / 2] },
    { key: 'waitingL2', count: flow.waitingL2, note: `${pctOf(flow.waitingL2, flow.sentL2)}% of escalations`, path: ribbon(X1 + NW, split, l2[1], X2, w2[0], w2[1]), node: w2, nodeX: X2, anchor: [(X1 + X2) / 2, (split + w2[0]) / 2] },
  ] satisfies Part[]).filter(p => p.count > 0)

  const [active, setActive] = useState<number | null>(null)
  const cur = active == null ? null : parts[active]
  const dim = (key: FlowKey) => (cur && cur.key !== key ? 0.35 : 1)
  const last = parts.length - 1
  /** Arrows step through the flows (both axes), Home / End jump, Escape clears, Enter opens. */
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && cur && onOpen) { e.preventDefault(); onOpen(cur.key); return }
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (active == null ? 0 : Math.min(last, active + 1))
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (active == null ? last : Math.max(0, active - 1))
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : e.key === 'Escape' ? null
      : undefined
    if (next === undefined) return
    e.preventDefault()
    setActive(next)
  }
  const tip: Tip | null = cur && {
    title: FLOW_LABEL[cur.key],
    rows: [{ label: 'Tickets', value: fmtN(cur.count), color: NODE[cur.key] }],
    note: [cur.note, onOpen ? 'Click to open these tickets' : null].filter(Boolean).join(' · '),
  }
  const hover = (i: number) => ({ onPointerEnter: () => setActive(i), style: { cursor: onOpen ? 'pointer' : 'default' } })

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel} Use the arrow keys to read each flow.${onOpen ? ' Press Enter to open its tickets.' : ''}`}
      onKeyDown={onKey}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      onClick={() => { if (cur && onOpen) onOpen(cur.key) }}
      className="tf-ichart"
      style={{ position: 'relative', outline: 'none' }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={SVG}>
        {parts.map((p, i) => p.path && (
          // The transparent stroke widens the hover target of thin bands.
          <path key={`b-${p.key}`} d={p.path} fill={BAND[p.key as Exclude<FlowKey, 'received'>]} stroke="transparent" strokeWidth={10} opacity={dim(p.key)} {...hover(i)} />
        ))}
        {parts.map((p, i) => (
          <rect key={`n-${p.key}`} x={p.nodeX} y={p.node[0]} width={NW} height={Math.max(2, p.node[1] - p.node[0])} rx={2}
            fill={NODE[p.key]} opacity={cur && cur.key !== p.key && !(cur.key === 'received') ? 0.5 : 1} {...hover(i)} />
        ))}

        {/* Labels, only where they don't cover a band */}
        <text x={X0 - 12} y={(r1[0] + r3[1]) / 2 - 4} textAnchor="end" style={LABEL}>Received</text>
        <text x={X0 - 12} y={(r1[0] + r3[1]) / 2 + 22} textAnchor="end" style={BIG}>{fmtN(flow.received)}</text>
        {flow.solvedL1 > 0 && (
          <g opacity={dim('solvedL1')}>
            <text x={X1 + NW + 12} y={(l1[0] + l1[1]) / 2 - 12} style={LABEL}>Solved at L1</text>
            <text x={X1 + NW + 12} y={(l1[0] + l1[1]) / 2 + 12} style={BIG}>{fmtN(flow.solvedL1)}</text>
            <text x={X1 + NW + 12} y={(l1[0] + l1[1]) / 2 + 30} style={{ ...AX, fill: 'var(--ink)' }}>{pctOf(flow.solvedL1, flow.received)}% of all tickets</text>
          </g>
        )}
        {flow.solvedL2 > 0 && <text x={X2 + NW + 12} y={(s2[0] + s2[1]) / 2 + 5} style={LABEL} opacity={dim('solvedL2')}>Solved by L2 · {fmtN(flow.solvedL2)}</text>}
        {flow.waitingL2 > 0 && (
          <g opacity={dim('waitingL2')}>
            <text x={X2 + NW + 12} y={(w2[0] + w2[1]) / 2 + 5} style={{ ...LABEL, fill: 'var(--status-no)' }}>Waiting at L2 · {fmtN(flow.waitingL2)}</text>
            <text x={X2 + NW + 12} y={(w2[0] + w2[1]) / 2 + 22} style={{ ...AX, fill: 'var(--ink)' }}>{pctOf(flow.waitingL2, flow.sentL2)}% of escalations</text>
          </g>
        )}
      </svg>
      {tip && cur && <Tooltip tip={tip} leftPct={(cur.anchor[0] / W) * 100} top={`${(cur.anchor[1] / H) * 100}%`} />}
      <div className="sr-only" aria-live="polite">{tip ? speak(tip) : ''}</div>
    </div>
  )
}

// ─── Six-month backlog forecast─────────────────────────────────────────────────────

/** A round axis from a multiple of 50 below the data to one above. */
function backlogAxis(lo: number, hi: number) {
  const step = hi - lo > 400 ? 100 : 50
  const min = Math.max(0, Math.floor((lo - 20) / step) * step)
  return { min, max: Math.ceil((hi + 10) / step) * step, step }
}

export function ForecastChart({ f, ariaLabel }: { f: Forecast; ariaLabel: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const W = 1100
  const H = 320
  const LEFT = 56
  const RIGHT = 1000
  const TOP = 28
  const BOT = 246
  const months = [...f.actual.map(a => a.month), ...f.months]
  const n = months.length
  const nowIdx = f.actual.length - 1
  const x = (i: number) => LEFT + (i * (RIGHT - LEFT)) / (n - 1)
  const all = [...f.actual.map(a => a.value), ...f.scenarios.flatMap(s => s.values), f.flat, ...(f.range ? [f.range.low, f.range.high] : [])]
  const ax = backlogAxis(Math.min(...all), Math.max(...all))
  const y = (v: number) => BOT - ((v - ax.min) / (ax.max - ax.min)) * (BOT - TOP)
  const ticks = Array.from({ length: (ax.max - ax.min) / ax.step + 1 }, (_, i) => ax.min + i * ax.step)
  const { active, setActive, onKeyDown } = useActiveIndex(n)

  const onPointerMove = (e: PointerEvent) => {
    const svg = ref.current
    if (!svg) return
    const box = svg.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    setActive(Math.max(0, Math.min(n - 1, Math.round(((px - LEFT) / (RIGHT - LEFT)) * (n - 1)))))
  }

  const line = (vals: number[], from: number) => vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(from + i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const ahead = (i: number) => i - nowIdx // months after today
  const fan = f.range
    ? (() => {
      // 80% range of "as now", widening with √h to its width at the horizon.
      const asNow = f.scenarios[0].values
      const half = (f.range.high - f.range.low) / 2
      const pts = asNow.map((v, i) => ({ i: nowIdx + 1 + i, w: half * Math.sqrt((i + 1) / HORIZON), v }))
      const upper = [`M${x(nowIdx)},${y(f.flat)}`, ...pts.map(p => `L${x(p.i)},${y(p.v + p.w)}`)]
      const lower = [...pts].reverse().map(p => `L${x(p.i)},${y(Math.max(0, p.v - p.w))}`)
      return `${upper.join(' ')} ${lower.join(' ')} Z`
    })()
    : null

  const years = [...new Set(months.map(m => m.slice(0, 4)))]
  const tip: Tip | null = active == null ? null : active <= nowIdx
    ? {
      title: active === nowIdx ? `Today, ${monthLong(months[active])} ${months[active].slice(0, 4)}` : `End of ${monthLong(months[active])} ${months[active].slice(0, 4)}`,
      rows: [{ label: 'Open backlog', value: fmtN(f.actual[active].value), color: 'var(--ink)' }],
      note: 'Actual',
    }
    : {
      title: `End of ${monthLong(months[active])} ${months[active].slice(0, 4)}`,
      rows: [
        ...f.scenarios.map(s => ({ label: scenarioLabel(f, s.key), value: fmtN(Math.round(s.values[ahead(active) - 1])), color: SCENARIO_COLORS[s.key] })),
        { label: 'Held flat', value: fmtN(f.flat), color: 'var(--ink)' },
      ],
      note: `Projection, ${ahead(active)} ${ahead(active) === 1 ? 'month' : 'months'} ahead`,
    }
  const tipY = active == null ? TOP : active <= nowIdx ? y(f.actual[active].value) : y(Math.max(...f.scenarios.map(s => s.values[ahead(active) - 1])))

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel} Use the arrow keys to read each month.`}
      onKeyDown={onKeyDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      className="tf-ichart"
      style={{ position: 'relative', outline: 'none', touchAction: 'pan-y' }}
    >
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={SVG}>
        <rect x={x(nowIdx)} y={TOP} width={RIGHT - x(nowIdx)} height={BOT - TOP} fill="color-mix(in oklab, var(--saffron) 12%, transparent)" />
        <text x={x(nowIdx) - 8} y={TOP + 14} textAnchor="end" style={AX}>Actual</text>
        <text x={x(nowIdx) + 8} y={TOP + 14} style={AX}>Projection</text>
        {ticks.map(v => (
          <g key={v}>
            <line x1={LEFT} x2={RIGHT} y1={y(v)} y2={y(v)} stroke={v === ax.min ? 'var(--line-strong)' : 'var(--line)'} />
            <text x={LEFT - 10} y={y(v) + 4} textAnchor="end" style={AX}>{fmtN(v)}</text>
          </g>
        ))}
        {active != null && <line x1={x(active)} x2={x(active)} y1={TOP} y2={BOT} stroke="var(--line-strong)" />}
        {fan && <path d={fan} fill="color-mix(in oklab, var(--chart-4) 12%, transparent)" />}
        <line x1={x(nowIdx)} x2={x(n - 1)} y1={y(f.flat)} y2={y(f.flat)} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="2 4" strokeLinecap="round" />
        <text x={x(n - 1) + 12} y={y(f.flat) + 4} style={AX}>{fmtN(f.flat)}</text>
        {f.scenarios.map(s => {
          const end = s.values[HORIZON - 1]
          return (
            <g key={s.key}>
              <path d={line([f.flat, ...s.values], nowIdx)} fill="none" stroke={SCENARIO_COLORS[s.key]} strokeWidth={2.5} strokeDasharray="7 5" />
              <circle cx={x(n - 1)} cy={y(end)} r={5} fill={SCENARIO_COLORS[s.key]} />
              <text x={x(n - 1) + 12} y={y(end) + 4} style={AXS}>{fmtN(Math.round(end))}</text>
              {active != null && active > nowIdx && <circle cx={x(active)} cy={y(s.values[ahead(active) - 1])} r={5} fill={SCENARIO_COLORS[s.key]} stroke="var(--surface-000)" strokeWidth={2} />}
            </g>
          )
        })}
        <path d={line(f.actual.map(a => a.value), 0)} fill="none" stroke="var(--ink)" strokeWidth={2.5} strokeLinejoin="round" />
        {f.actual.map((a, i) => <circle key={a.month} cx={x(i)} cy={y(a.value)} r={i === active ? 6 : 4} fill="var(--ink)" />)}
        <text x={x(0)} y={y(f.actual[0].value) - 12} textAnchor="middle" style={AXS}>{fmtN(f.actual[0].value)}</text>
        <text x={x(nowIdx)} y={y(f.flat) - 14} textAnchor="middle" style={AXS} paintOrder="stroke" stroke="var(--surface-000)" strokeWidth={4}>{fmtN(f.flat)} today</text>
        {months.map((m, i) => <text key={m} x={x(i)} y={BOT + 20} textAnchor="middle" style={i === active ? AXS : AX}>{monthShort(m)}</text>)}
        {years.map(yr => {
          const idx = months.map((m, i) => (m.startsWith(yr) ? i : -1)).filter(i => i >= 0)
          return <text key={yr} x={(x(idx[0]) + x(idx[idx.length - 1])) / 2} y={BOT + 38} textAnchor="middle" style={AX}>{yr}</text>
        })}
      </svg>
      {tip && active != null && <Tooltip tip={tip} leftPct={(x(active) / W) * 100} top={`${(tipY / H) * 100}%`} />}
      <div className="sr-only" aria-live="polite">{tip ? speak(tip) : ''}</div>
    </div>
  )
}

/** Percents with one decimal; counts with one decimal below 100, whole from 100 (197, 20.7). */
export const fmtValue = (unit: '%' | '') => (v: number) => (unit === '%' ? `${fmtNum(v)}%` : v >= 100 ? fmtN(Math.round(v)) : fmtNum(v))
