'use client'

/**
 * Speed vs escalation: one bubble per engineer, escalation rate across, average days to resolve up,
 * bubble area by ticket volume. A dashed line marks the team escalation rate; bubbles right of it are ochre.
 * Labels go beside, above or below their bubble, wherever they collide with nothing; when no place is free
 * the detail line is dropped first.
 *
 * Interaction: hover a bubble (or step through them with the arrow keys, Home / End) to dim the others and read
 * its figures in a tooltip, announced to screen readers; Escape hides it. Click, Enter or Space picks the engineer
 * (the same selection as the scorecard, which opens their detail); the picked bubble keeps a dark ring.
 */
import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { Tooltip, speak, type Tip } from '@/app/(app)/dashboard/trends/TrendsCharts'
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import type { EngineerStat, EngineerTeam } from '../types'
import { escPctOf, isAboveTeamRate } from './findings'

const W = 600
const H = 330
const M = { top: 48, right: 20, bottom: 56, left: 44 }
const PW = W - M.left - M.right
const PH = H - M.top - M.bottom
const LINE = 15
const GAP = 6

export const ABOVE_COLOR = 'var(--chart-2)'
export const BELOW_COLOR = 'var(--chart-1)'

type Box = { x: number; y: number; w: number; h: number }
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const inside = (a: Box) => a.x >= 0 && a.x + a.w <= W && a.y >= 0 && a.y + a.h <= M.top + PH + 4

/** Rough text widths at 12px (no DOM measuring: the chart also renders for print). */
const nameWidth = (t: string) => t.length * 7
const detailWidth = (t: string) => t.length * 6.4

export interface Bubble { id: string; cx: number; cy: number; r: number; name: string; detail: string }
export interface PlacedLabel { id: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; detail: boolean }

/** Biggest bubbles first: right, left, above, below with both lines; then the same with the name only. */
export function placeLabels(bubbles: Bubble[], reserved: Box[] = []): PlacedLabel[] {
  const taken: Box[] = [...reserved, ...bubbles.map(b => ({ x: b.cx - b.r, y: b.cy - b.r, w: b.r * 2, h: b.r * 2 }))]
  const placed: PlacedLabel[] = []
  for (const b of [...bubbles].sort((p, q) => q.r - p.r)) {
    let chosen: { label: PlacedLabel; box: Box } | null = null
    for (const detail of [true, false]) {
      const w = Math.max(nameWidth(b.name), detail ? detailWidth(b.detail) : 0)
      const h = detail ? LINE * 2 : LINE
      const options: { label: PlacedLabel; box: Box }[] = [
        { box: { x: b.cx + b.r + GAP, y: b.cy - h / 2, w, h }, label: { id: b.id, x: b.cx + b.r + GAP, y: b.cy - h / 2, anchor: 'start', detail } },
        { box: { x: b.cx - b.r - GAP - w, y: b.cy - h / 2, w, h }, label: { id: b.id, x: b.cx - b.r - GAP, y: b.cy - h / 2, anchor: 'end', detail } },
        { box: { x: b.cx - w / 2, y: b.cy - b.r - 4 - h, w, h }, label: { id: b.id, x: b.cx, y: b.cy - b.r - 4 - h, anchor: 'middle', detail } },
        { box: { x: b.cx - w / 2, y: b.cy + b.r + 4, w, h }, label: { id: b.id, x: b.cx, y: b.cy + b.r + 4, anchor: 'middle', detail } },
      ]
      chosen = options.find(o => inside(o.box) && !taken.some(t => overlaps(o.box, t))) ?? null
      if (chosen) break
    }
    if (!chosen) {
      // Nowhere free: the name alone, on whichever side stays inside the chart.
      const w = nameWidth(b.name)
      const right = b.cx + b.r + GAP + w <= W
      chosen = {
        box: { x: right ? b.cx + b.r + GAP : b.cx - b.r - GAP - w, y: b.cy - LINE / 2, w, h: LINE },
        label: { id: b.id, x: right ? b.cx + b.r + GAP : b.cx - b.r - GAP, y: b.cy - LINE / 2, anchor: right ? 'start' : 'end', detail: false },
      }
    }
    taken.push(chosen.box)
    placed.push(chosen.label)
  }
  return placed
}

/** Axis top: a round step giving three or four gridlines. */
function yAxis(maxDays: number): { max: number; step: number } {
  const top = Math.max(maxDays, 1)
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200].find(x => top / x <= 3.5) ?? 500
  return { max: Math.max(top, Math.floor(top / step) * step), step }
}

/** Escalation-rate axis, shared with the scorecard's rate bars: 0 to a multiple of 5, at least 10%. */
export function rateAxis(maxRate: number): { max: number; step: number } {
  let max = Math.max(10, Math.ceil(maxRate / 5) * 5)
  if (max - maxRate < 2) max += 5
  return { max, step: max <= 30 ? 5 : max <= 60 ? 10 : 20 }
}

/** Pointer slack around a bubble, in chart units, so the smallest ones are easy to hit. */
const HIT_SLACK = 8

/** The bubble under (or just beside) a point: inside one, the smallest (it is drawn on top); else the nearest edge. */
export function hitBubble(bubbles: Bubble[], px: number, py: number): Bubble | null {
  let inside: Bubble | null = null
  let near: { b: Bubble; d: number } | null = null
  for (const b of bubbles) {
    const d = Math.hypot(px - b.cx, py - b.cy) - b.r
    if (d <= 0) { if (!inside || b.r < inside.r) inside = b }
    else if (d <= HIT_SLACK && (!near || d < near.d)) near = { b, d }
  }
  return inside ?? near?.b ?? null
}

export default function SpeedChart({ rows, team, labels, ariaLabel, selected = null, onSelect }: {
  /** Engineers with at least one resolved ticket. */
  rows: EngineerStat[]
  team: EngineerTeam
  /** Short names by id. */
  labels: Map<string, string>
  ariaLabel: string
  /** The picked engineer's id: their bubble keeps a ring. */
  selected?: string | null
  /** Called with an engineer's id on click, Enter or Space. */
  onSelect?: (id: string) => void
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [active, setActive] = useState<string | null>(null)
  const maxTotal = Math.max(1, ...rows.map(e => e.total))
  const radius = (n: number) => 5 + 15 * Math.sqrt(n / maxTotal)
  const x = rateAxis(Math.max(team.escalationPct, ...rows.map(escPctOf)))
  // Headroom: the axis reaches high enough that every bubble (and its 2px edge) stays below the plot top,
  // clear of the team label and the axis title in the margin above.
  const y = yAxis(Math.max(...rows.map(e => (e.avgDays * PH) / (PH - radius(e.total) - 2))))
  const sx = (v: number) => M.left + (v / x.max) * PW
  const sy = (v: number) => M.top + PH - (v / y.max) * PH

  const bubbles: Bubble[] = rows.map(e => ({
    id: e.id,
    cx: sx(escPctOf(e)),
    cy: sy(e.avgDays),
    r: radius(e.total),
    name: labels.get(e.id) ?? e.name,
    detail: `${fmtN(e.escalationPct)}% · ${fmtNum(e.avgDays)} d`,
  }))
  const teamX = sx(team.escalationPct)
  const teamLabel = `Team ${fmtNum(team.escalationPct)}%`
  // Right of the line; left of it when that would run off the chart.
  const teamW = detailWidth(teamLabel)
  const teamLeft = teamX + 6 + teamW > W
  const teamTextX = teamLeft ? teamX - 6 : teamX + 6
  const teamBox: Box = { x: teamLeft ? teamX - 8 - teamW : teamX + 4, y: M.top - 22, w: teamW, h: LINE }
  const axisTitle: Box = { x: M.left, y: 0, w: 170, h: 20 }
  const placed = new Map(placeLabels(bubbles, [teamBox, axisTitle]).map(l => [l.id, l]))

  const xTicks = Array.from({ length: x.max / x.step + 1 }, (_, i) => i * x.step)
  const yTicks = Array.from({ length: Math.floor(y.max / y.step) + 1 }, (_, i) => i * y.step)
  const byId = new Map(rows.map(e => [e.id, e]))

  // ── Interaction ──
  /** Keyboard order: left to right along the escalation axis, then top to bottom. */
  const order = [...bubbles].sort((a, b) => a.cx - b.cx || a.cy - b.cy)
  const cur = active == null ? null : bubbles.find(b => b.id === active) ?? null
  const curRow = cur ? byId.get(cur.id)! : null

  /** The bubble under a pointer event, in chart units. */
  const hitAt = (clientX: number, clientY: number) => {
    const ctm = svgRef.current?.getScreenCTM()
    if (!ctm) return null
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return hitBubble(bubbles, p.x, p.y)
  }
  const onPointerMove = (e: PointerEvent) => setActive(hitAt(e.clientX, e.clientY)?.id ?? null)
  const onClick = (e: MouseEvent) => {
    const b = hitAt(e.clientX, e.clientY)
    if (b) { setActive(b.id); onSelect?.(b.id) }
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === 'Enter' || e.key === ' ') && cur) { e.preventDefault(); onSelect?.(cur.id); return }
    const i = cur ? order.indexOf(cur) : -1
    const last = order.length - 1
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? order[i < 0 ? 0 : Math.min(last, i + 1)]
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? order[i < 0 ? last : Math.max(0, i - 1)]
      : e.key === 'Home' ? order[0]
      : e.key === 'End' ? order[last]
      : e.key === 'Escape' ? null
      : undefined
    if (next === undefined) return
    e.preventDefault()
    setActive(next?.id ?? null)
  }
  const dim = (id: string) => (cur && cur.id !== id ? 0.35 : 1)

  const tip: Tip | null = curRow && {
    title: curRow.name,
    rows: [
      { label: 'Tickets', value: fmtN(curRow.total) },
      { label: 'Escalated', value: `${fmtN(curRow.escalated)} · ${fmtN(curRow.escalationPct)}%` },
      { label: 'Average days to resolve', value: `${fmtNum(curRow.avgDays)} d` },
    ],
    note: onSelect ? (selected === curRow.id ? 'Click to close the detail' : 'Click for the engineer detail') : null,
  }

  return (
    <div
      className="tf-ichart"
      tabIndex={0}
      role="group"
      aria-label={`${ariaLabel} Use the arrow keys to read each engineer.${onSelect ? ' Press Enter to open their detail.' : ''}`}
      onKeyDown={onKeyDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      onClick={onClick}
      style={{ cursor: cur && onSelect ? 'pointer' : undefined }}
    >
      <svg ref={svgRef} className="tf-chart tf-speed" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {yTicks.map(v => (
          <line key={`y${v}`} x1={M.left} x2={W - M.right} y1={sy(v)} y2={sy(v)} stroke={v === 0 ? 'var(--line-strong)' : 'var(--line)'} />
        ))}
        {team.total > 0 && (
          <line x1={teamX} x2={teamX} y1={M.top - 24} y2={M.top + PH} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="4 4" aria-hidden="true" />
        )}

        {/* Bigger bubbles first, so the small ones stay visible on top. */}
        {[...bubbles].sort((a, b) => b.r - a.r).map(b => {
          const e = byId.get(b.id)!
          return (
            <circle key={b.id} className="tf-speed__bubble" cx={b.cx} cy={b.cy} r={b.r}
              fill={isAboveTeamRate(e, team) ? ABOVE_COLOR : BELOW_COLOR} opacity={dim(b.id)}
              stroke={cur?.id === b.id ? 'var(--ink)' : 'var(--surface-000)'} strokeWidth={cur?.id === b.id ? 2 : 1.5} />
          )
        })}

        {/* The picked engineer: a dark ring just outside the bubble. */}
        {bubbles.filter(b => b.id === selected).map(b => (
          <circle key={`s${b.id}`} cx={b.cx} cy={b.cy} r={b.r + 3.5} fill="none" stroke="var(--ink)" strokeWidth={2} aria-hidden="true" />
        ))}

        {/* All text after the bubbles, with a halo (tf-speed__halo), so no bubble ever covers it. */}
        <g className="tf-speed__halo">
          <text className="tf-chart__ax" x={M.left} y={14}>Average days to resolve</text>
          {yTicks.map(v => (
            <text key={`y${v}`} className="tf-chart__ax" x={M.left - 8} y={sy(v) + 4} textAnchor="end">{v === 0 ? '0' : `${fmtNum(v)} d`}</text>
          ))}
          {xTicks.map((v, i) => (
            <text key={`x${v}`} className="tf-chart__ax" x={sx(v)} y={M.top + PH + 22}
              textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}>{fmtN(v)}%</text>
          ))}
          <text className="tf-chart__ax" x={M.left + PW / 2} y={H - 8} textAnchor="middle">Escalation rate</text>
          {team.total > 0 && (
            <text className="tf-speed__team" x={teamTextX} y={M.top - 12} textAnchor={teamLeft ? 'end' : 'start'} aria-hidden="true">{teamLabel}</text>
          )}
        </g>

        {bubbles.map(b => {
          const l = placed.get(b.id)
          if (!l) return null
          return (
            <text key={`l${b.id}`} className="tf-speed__label tf-speed__halo" x={l.x} y={l.y} textAnchor={l.anchor} opacity={dim(b.id)} aria-hidden="true">
              <tspan className="tf-speed__name" x={l.x} dy={12}>{b.name}</tspan>
              {l.detail && <tspan className="tf-speed__detail" x={l.x} dy={LINE}>{b.detail}</tspan>}
            </text>
          )
        })}
      </svg>
      {tip && cur && <Tooltip tip={tip} leftPct={(cur.cx / W) * 100} top={`${((cur.cy - cur.r) / H) * 100}%`} />}
      <div className="sr-only" aria-live="polite">{tip ? speak(tip) : ''}</div>
    </div>
  )
}
