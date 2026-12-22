'use client'

/**
 * The Trends tables, in DS `md-table` markup (the DS Table component can't style single rows): 36px rows,
 * right-aligned mono numbers, bar cells with the value beside the track. Each scrolls sideways in its own box.
 */
import type { ReactNode } from 'react'
import NextLink from 'next/link'
import { Badge, Icon } from '@mdesign-solutions/ui'
import type { PartnerRow, PromiseSection, TopicRow } from './types'
import { OTHER_PARTNERS, fmtDays, fmtN, fmtNum, fmtPct } from './format'
import { isFarBelow } from './findings'

const NO_TOPIC = 'No topic'
const dash = <span style={{ color: 'var(--ink-muted)' }}>—</span>

/** Track width a share fills: the largest share rounded up (to 5 points above 20%, else to 2), so the top bar nearly fills it. */
export function shareScale(maxShare: number): number {
  if (maxShare <= 0) return 1
  const step = maxShare > 20 ? 5 : 2
  return Math.ceil(maxShare / step) * step
}

/** An 8px track with a fill, the value beside it; an optional tick marks a reference value (0–100 scale). */
function BarCell({
  pct, scale, muted, onTint, tick, valueWidth, value,
}: {
  pct: number | null
  scale: number
  muted?: boolean
  /** On a tinted row the track is white. */
  onTint?: boolean
  tick?: number | null
  valueWidth: number
  value?: ReactNode
}) {
  if (pct == null) return dash
  return (
    <div className="tf-bar">
      <div className="tf-bar__track" style={onTint ? { background: 'var(--surface-000)' } : undefined}>
        <div className="tf-bar__fill" style={{ width: `${Math.min(100, (pct / scale) * 100)}%`, background: muted ? 'var(--ink-muted)' : 'var(--chart-1)' }} />
        {tick != null && <div className="tf-bar__tick" style={{ left: `${tick}%` }} aria-hidden="true" />}
      </div>
      <span className="data tf-bar__value" style={{ width: valueWidth }}>{value ?? fmtPct(pct)}</span>
    </div>
  )
}

function PartnerLink({ name }: { name: string }) {
  return <NextLink href={`/dashboard/partners/${encodeURIComponent(name)}`} className="label tf-link">{name}</NextLink>
}

const Empty = ({ cols }: { cols: number }) => (
  <tr><td colSpan={cols} className="md-table__empty">No tickets in this period.</td></tr>
)

// ─── Service promise: by category ────────────────────────────────────────────

export function CategoryTable({ rows, overallPct }: { rows: PromiseSection['byCategory']; overallPct: number | null }) {
  const shown = rows.filter(r => r.resolved > 0)
  // The worst category (lowest within-promise rate), flagged when it's under the overall rate.
  const worst = shown
    .filter(r => r.withinPromisePct != null)
    .sort((a, b) => (a.withinPromisePct as number) - (b.withinPromisePct as number))[0]
  const flagged = worst && overallPct != null && (worst.withinPromisePct as number) < overallPct ? worst.category : null

  return (
    <div className="md-table-wrap">
      <table className="md-table tf-t">
        <thead>
          <tr>
            <th scope="col" style={{ width: '31%' }}>Category</th>
            <th scope="col" className="is-end" style={{ width: '23%' }}>Resolved</th>
            <th scope="col" className="is-end" style={{ width: '26%' }}>In promise</th>
            <th scope="col" className="is-end" style={{ width: '20%' }}>Days</th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 && <Empty cols={4} />}
          {shown.map(r => {
            const bad = r.category === flagged
            const cell = bad ? { color: 'var(--status-no)', fontWeight: 700 } : undefined
            return (
              <tr key={r.category}>
                <th scope="row" className="body-ui tf-t__rowhead" style={bad ? { color: 'var(--status-no)', fontWeight: 700 } : undefined}>{r.label}</th>
                <td className="is-end is-mono" style={cell}>{fmtN(r.resolved)}</td>
                <td className="is-end is-mono" style={cell}>{fmtPct(r.withinPromisePct)}</td>
                <td className="is-end is-mono" style={cell}>{fmtDays(r.medianDays)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ─── Who and what drives demand ──────────────────────────────────────────────

function Caption({ title, note }: { title: string; note: string }) {
  return (
    <caption className="md-table__caption">
      {title} <span className="body-sm" style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>· {note}</span>
    </caption>
  )
}

export function PartnersTable({ rows, overallPct }: { rows: PartnerRow[]; overallPct: number | null }) {
  const scale = shareScale(Math.max(0, ...rows.map(r => r.sharePct)))
  return (
    <div className="md-table-wrap">
      <table className="md-table tf-t tf-t--wide">
        <Caption title="Partners" note={`sorted by tickets; the dark tick marks the ${fmtPct(overallPct)} average`} />
        <thead>
          <tr>
            <th scope="col" style={{ width: '16%' }}>Partner</th>
            <th scope="col" className="is-end" style={{ width: '9%' }}>Tickets</th>
            <th scope="col" style={{ width: '21%' }}>Share</th>
            <th scope="col" style={{ width: '28%' }}>Within promise</th>
            <th scope="col" className="is-end" style={{ width: '12%' }}>Avoidable</th>
            <th scope="col" className="is-end" style={{ width: '14%' }}>Avoidable %</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <Empty cols={6} />}
          {rows.map(r => {
            const other = r.partner === OTHER_PARTNERS
            const bad = !other && isFarBelow(r.withinPromisePct, overallPct)
            const tint = bad ? { background: 'var(--status-no-subtle)' } : undefined
            return (
              <tr key={r.partner}>
                <td style={tint}>{other ? <span className="body-ui" style={{ color: 'var(--ink-muted)' }}>{r.partner}</span> : <PartnerLink name={r.partner} />}</td>
                <td className="is-end is-mono" style={tint}>{fmtN(r.received.current)}</td>
                <td style={tint}><BarCell pct={r.sharePct} scale={scale} muted={other} onTint={bad} valueWidth={48} /></td>
                <td style={tint}>
                  <div className="tf-bar">
                    <BarCell
                      pct={r.withinPromisePct}
                      scale={100}
                      muted={other}
                      onTint={bad}
                      tick={overallPct}
                      valueWidth={56}
                      value={bad ? <span style={{ color: 'var(--status-no)', fontWeight: 700 }}>{fmtPct(r.withinPromisePct)}</span> : undefined}
                    />
                    {bad && (
                      <span className="tf-flag" style={{ color: 'var(--status-no)' }}>
                        <Icon name="triangle-alert" size={16} label="Far below average" />
                      </span>
                    )}
                  </div>
                </td>
                <td className="is-end is-mono" style={tint}>{fmtN(r.avoidable)}</td>
                <td className="is-end is-mono" style={tint}>{fmtPct(r.avoidablePct)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function TopicsTable({ rows, writeFirst }: { rows: TopicRow[]; writeFirst: string | null }) {
  const scale = shareScale(Math.max(0, ...rows.map(r => r.sharePct)))
  // Bold the highest avoidable rate (other than the "Write first" row, already bold), among topics with 10+ tickets.
  const topRate = rows
    .filter(r => r.topic !== NO_TOPIC && r.topic !== writeFirst && r.received.current >= 10 && r.avoidablePct != null)
    .sort((a, b) => (b.avoidablePct as number) - (a.avoidablePct as number))[0]?.topic

  return (
    <div className="md-table-wrap">
      <table className="md-table tf-t tf-t--wide">
        <Caption title="Issue topics" note="avoidable tickets show which doc pages pay off first" />
        <thead>
          <tr>
            <th scope="col" style={{ width: '26%' }}>Topic</th>
            <th scope="col" className="is-end" style={{ width: '9%' }}>Tickets</th>
            <th scope="col" style={{ width: '21%' }}>Share</th>
            <th scope="col" style={{ width: '18%' }}>Mostly from</th>
            <th scope="col" className="is-end" style={{ width: '12%' }}>Avoidable</th>
            <th scope="col" className="is-end" style={{ width: '14%' }}>Avoidable %</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <Empty cols={6} />}
          {rows.map(r => {
            const none = r.topic === NO_TOPIC
            const first = r.topic === writeFirst
            const tint = first ? { background: 'var(--tile-teal-subtle)' } : undefined
            const bold = first ? { ...tint, fontWeight: 700 } : undefined
            return (
              <tr key={r.topic}>
                <td className="body-ui" style={tint}>
                  {first ? (
                    <div className="tf-topic">
                      <span style={{ fontWeight: 600 }}>{r.topic}</span>
                      <Badge variant="teal">Write first</Badge>
                    </div>
                  ) : <span style={none ? { color: 'var(--ink-muted)' } : undefined}>{r.topic}</span>}
                </td>
                <td className="is-end is-mono" style={tint}>{fmtN(r.received.current)}</td>
                <td style={tint}><BarCell pct={r.sharePct} scale={scale} muted={none} onTint={first} valueWidth={48} /></td>
                <td className="body-ui" style={tint}>
                  {r.topPartner?.partner
                    ? <>{r.topPartner.partner} <span className="data" style={{ color: 'var(--ink-muted)' }}>{fmtNum(r.topPartner.pct)}%</span></>
                    : <span style={{ color: 'var(--ink-muted)' }}>Not reported</span>}
                </td>
                <td className="is-end is-mono" style={bold ?? tint}>{fmtN(r.avoidable)}</td>
                <td className="is-end is-mono" style={bold ?? (r.topic === topRate ? { fontWeight: 700 } : undefined)}>{fmtPct(r.avoidablePct)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
