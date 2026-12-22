'use client'

/**
 * Internal dashboard › Engineers (ADMIN only): KPIs, "Needs a decision", who handles the tickets, speed vs
 * escalation, and the engineer scorecard with an inline detail for the picked row. Report layout shared with
 * Trends and Escalations (ReportBlocks, `tf-*` rules in globals.css).
 *
 * Data: /api/admin/engineers for tickets started in the period, fetched by InternalDashboardClient (the head
 * above the tabs needs it too). Team figures cover engineers only; other accounts are listed last and left out.
 */
import { useEffect, useRef, useState } from 'react'
import { Button, EmptyState, Grid, Icon, Skeleton, SkeletonGroup, Stat } from '@mdesign-solutions/ui'
import { DecisionCard, Note, ReportCard as Card, Section } from '@/components/dashboard/ReportBlocks'
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import type { EngineerData, EngineerStat } from '../types'
import SpeedChart, { ABOVE_COLOR, BELOW_COLOR, rateAxis } from './SpeedChart'
import {
  daysRange, decisionFindings, escPctOf, evenSplitNote, findingsTakeaway, fmtRange, isAboveTeamRate, isLowDone, names,
  ordinal, shareSegments, shortNames, topShare, versusDays, versusDone, versusEsc, workloadTakeaway,
  type Period, type Versus,
} from './findings'

const s = (n: number, one: string, many = `${one}s`) => `${fmtN(n)} ${n === 1 ? one : many}`
/** Always one decimal, so the shares line up: 8.0%, 30.6%. */
const pctFixed = (n: number) => n.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function Swatch({ color, shape = 'box' }: { color: string; shape?: 'box' | 'dot' }) {
  return <span className={`tf-legend__swatch tf-legend__swatch--${shape}`} style={{ background: color }} aria-hidden="true" />
}

// ─── Workload and quality ────────────────────────────────────────────────────

function ShareCard({ data }: { data: EngineerData }) {
  const { total } = data.team
  const segments = shareSegments(data.byEngineer, total)
  const nDigits = Math.max(...segments.map(x => fmtN(x.count).length))
  return (
    <Card title="Who handles the tickets" sub={`Share of ${s(total, 'ticket')}.`}>
      <div className="tf-stack" role="img" aria-label={segments.map(x => `${x.label}: ${pctFixed(x.pct)}%`).join(', ')}>
        {segments.filter(x => x.count > 0).map(x => (
          <div key={x.key} className="tf-stack__seg" style={{ width: `${(x.count / total) * 100}%`, background: x.color }} />
        ))}
      </div>
      <ul className="tf-shares">
        {segments.map(x => (
          <li key={x.key}>
            <Swatch color={x.color} />
            <span className="body-ui tf-shares__name">{x.label}</span>
            <span className="data tf-shares__n" style={{ width: `${nDigits}ch` }}>{fmtN(x.count)}</span>
            <span className="data tf-shares__p">{pctFixed(x.pct)}%</span>
          </li>
        ))}
      </ul>
      {data.byEngineer.length >= 2 && <Note>{evenSplitNote(data.byEngineer.length)}</Note>}
    </Card>
  )
}

function SpeedCard({ data, selected, onToggle }: { data: EngineerData; selected: string | null; onToggle: (id: string) => void }) {
  const shown = data.byEngineer.filter(e => e.resolvedWithDays > 0)
  const missing = data.byEngineer.filter(e => e.resolvedWithDays === 0)
  const labels = shortNames(data.byEngineer)
  const legend = (
    <div className="tf-legend">
      <span className="caption tf-legend__item"><Swatch color={ABOVE_COLOR} shape="dot" />Above team rate</span>
      <span className="caption tf-legend__item"><Swatch color={BELOW_COLOR} shape="dot" />At or below</span>
    </div>
  )
  const summary = shown.map(e => `${e.name}: ${fmtN(e.escalationPct)}% escalated, ${fmtNum(e.avgDays)} days`).join('; ')
  return (
    <Card title="Speed vs escalation" sub="Bubble size is ticket volume. Bottom left is best. Pick a bubble for that engineer's detail." aside={shown.length > 0 ? legend : undefined}>
      {shown.length === 0 ? <Note>No ticket was resolved in this period.</Note> : (
        <SpeedChart
          rows={shown}
          team={data.team}
          labels={labels}
          selected={selected}
          onSelect={onToggle}
          ariaLabel={`Average days to resolve against escalation rate, per engineer. Team escalation rate ${fmtNum(data.team.escalationPct)}%. ${summary}.`}
        />
      )}
      {missing.length > 0 && shown.length > 0 && (
        <Note>Not shown, no resolved ticket yet: {missing.map(e => e.name).join(', ')}.</Note>
      )}
    </Card>
  )
}

// ─── Engineer scorecard ──────────────────────────────────────────────────────

/** Done (teal) and still open (grey) on one track; `scale` is the largest ticket count. */
function TicketsBar({ e, scale, muted }: { e: EngineerStat; scale: number; muted?: boolean }) {
  const w = (n: number) => `${(n / (scale || 1)) * 100}%`
  return (
    <div className="tf-bar__track tf-split">
      <div style={{ width: w(e.done), background: muted ? 'var(--ink-muted)' : 'var(--chart-1)' }} />
      <div style={{ width: w(e.open), background: 'var(--ink-muted)' }} />
    </div>
  )
}

function RateBar({ value, scale, tick }: { value: number; scale: number; tick: number }) {
  return (
    <div className="tf-bar__track">
      <div className="tf-bar__fill" style={{ width: `${Math.min(100, (value / (scale || 1)) * 100)}%`, background: 'var(--chart-1)' }} />
      <div className="tf-bar__tick" style={{ left: `${Math.min(100, (tick / (scale || 1)) * 100)}%` }} aria-hidden="true" />
    </div>
  )
}

function Scorecard({ data, selected, onToggle }: { data: EngineerData; selected: string | null; onToggle: (id: string) => void }) {
  const { team, byEngineer, others } = data
  const all = [...byEngineer, ...others]
  const scale = Math.max(1, ...all.map(e => e.total))
  const rateScale = rateAxis(Math.max(team.escalationPct, ...byEngineer.map(escPctOf))).max
  const nDigits = Math.max(1, ...all.map(e => fmtN(e.total).length))
  const oDigits = Math.max(1, ...all.map(e => fmtN(e.open).length))
  const counts = (e: EngineerStat) => (
    <span className="data tf-bar__value tf-counts">
      <span style={{ width: `${nDigits}ch` }}>{fmtN(e.total)}</span>
      {' · '}
      <span style={{ width: `${oDigits}ch` }}>{fmtN(e.open)}</span>
      {' open'}
    </span>
  )

  return (
    <div className="md-table-wrap">
      <table className="md-table tf-t tf-t--eng">
        <caption className="md-table__caption">
          All engineers{' '}
          <span className="body-sm" style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>
            · teal = done, grey = still open; the dark tick marks the {fmtNum(team.escalationPct)}% team escalation rate
          </span>
        </caption>
        <thead>
          <tr>
            <th scope="col" style={{ width: '19%' }}>Engineer</th>
            <th scope="col" style={{ width: '31%' }}>Tickets</th>
            <th scope="col" className="is-end" style={{ width: '8%' }}>Done</th>
            <th scope="col" className="is-end" style={{ width: '10%' }}>Avg days</th>
            <th scope="col" style={{ width: '32%' }}>Escalation rate</th>
          </tr>
        </thead>
        <tbody>
          {byEngineer.length === 0 && <tr><td colSpan={5} className="md-table__empty">No engineer handled a ticket in this period.</td></tr>}
          {byEngineer.map(e => {
            const isSel = selected === e.id
            const low = isLowDone(e, team)
            const high = isAboveTeamRate(e, team)
            return (
              <tr key={e.id} className={`is-clickable${isSel ? ' is-selected' : ''}`} onClick={() => onToggle(e.id)}>
                <th scope="row" className="tf-t__rowhead">
                  <button
                    type="button"
                    id={`eng-btn-${e.id}`}
                    className="tf-rowbtn body-ui"
                    aria-expanded={isSel}
                    aria-controls={isSel ? 'engineer-detail' : undefined}
                    onClick={ev => { ev.stopPropagation(); onToggle(e.id) }}
                  >
                    {e.name}
                  </button>
                </th>
                <td><div className="tf-bar"><TicketsBar e={e} scale={scale} />{counts(e)}</div></td>
                <td className="is-end is-mono" style={low ? { color: 'var(--status-no)', fontWeight: 700 } : undefined}>{fmtN(e.donePct)}%</td>
                <td className="is-end is-mono">{e.resolvedWithDays > 0 ? `${fmtNum(e.avgDays)} d` : <span style={{ color: 'var(--ink-muted)' }}>—</span>}</td>
                <td>
                  <div className="tf-bar">
                    <RateBar value={escPctOf(e)} scale={rateScale} tick={team.escalationPct} />
                    <span className="data tf-bar__value" style={{ width: 44, ...(high ? { color: 'var(--status-no)', fontWeight: 700 } : {}) }}>{fmtN(e.escalationPct)}%</span>
                    <span className="tf-flag" style={{ color: 'var(--status-no)', width: 16 }}>
                      {high && <Icon name="triangle-alert" size={16} label="Above the team escalation rate" />}
                    </span>
                  </div>
                </td>
              </tr>
            )
          })}
          {others.map(e => (
            <tr key={e.id} className="tf-t__other">
              <th scope="row" className="tf-t__rowhead">
                <span className="body-ui">{e.name} <span style={{ color: 'var(--ink-muted)' }}>(not an engineer)</span></span>
              </th>
              <td><div className="tf-bar"><TicketsBar e={e} scale={scale} muted />{counts(e)}</div></td>
              <td className="is-end is-mono">{fmtN(e.donePct)}%</td>
              <td className="is-end is-mono">{e.resolvedWithDays > 0 ? `${fmtNum(e.avgDays)} d` : <span style={{ color: 'var(--ink-muted)' }}>—</span>}</td>
              <td className="body-sm" style={{ color: 'var(--ink-muted)' }}>Left out of team averages</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function VersusLine({ team, versus }: { team: string; versus: Versus }) {
  return (
    <p className="label tf-detail__vs" style={versus.good === false ? { color: 'var(--status-no)' } : undefined}>
      Team {team}: {versus.word}
    </p>
  )
}

const MIX_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)']

function EngineerDetail({ e, data, onClose }: { e: EngineerStat; data: EngineerData; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const { team, byEngineer } = data
  const rank = byEngineer.findIndex(x => x.id === e.id) + 1

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [e.id])

  const noCategory = Math.max(0, e.total - e.cat1 - e.cat2 - e.cat3)
  const mix = [
    { label: 'Cat. 1', count: e.cat1, color: MIX_COLORS[0] },
    { label: 'Cat. 2', count: e.cat2, color: MIX_COLORS[1] },
    { label: 'Cat. 3', count: e.cat3, color: MIX_COLORS[2] },
    ...(noCategory > 0 ? [{ label: 'No category', count: noCategory, color: 'var(--ink-muted)' }] : []),
  ]
  const mixText = mix.map(m => `${m.label}: ${fmtN(m.count)}`).join(' · ')

  return (
    <div ref={ref} id="engineer-detail" className="tf-card tf-detail print-avoid-break" role="region" aria-label={`Engineer detail: ${e.name}`}>
      <div className="tf-card__top">
        <div className="tf-card__head">
          <span className="eyebrow tf-eyebrow">Engineer detail</span>
          <h3 className="heading-sm">{e.name}</h3>
          <p className="body-sm">{s(e.total, 'ticket')}, {ordinal(rank)} of {fmtN(byEngineer.length)} by volume. Compared with the whole team, weighted by tickets.</p>
        </div>
        <div className="no-print">
          <Button variant="ghost" size="sm" iconStart="x" onClick={onClose}>Close</Button>
        </div>
      </div>
      <div className="tf-detail__tiles">
        <div className="tf-detail__tile">
          <span className="body-sm tf-detail__label">Done</span>
          <span className="heading-md tf-detail__value">{fmtN(e.donePct)}%</span>
          <VersusLine team={`${fmtNum(team.donePct)}%`} versus={versusDone(e, team)} />
        </div>
        <div className="tf-detail__tile">
          <span className="body-sm tf-detail__label">Average days</span>
          {e.resolvedWithDays > 0 ? (
            <>
              <span className="heading-md tf-detail__value">{fmtNum(e.avgDays)} d</span>
              <VersusLine team={`${fmtNum(team.avgDays)} d`} versus={versusDays(e, team)} />
            </>
          ) : (
            <>
              <span className="heading-md tf-detail__value">—</span>
              <p className="body-sm tf-detail__vs" style={{ color: 'var(--ink-muted)' }}>No resolved ticket yet</p>
            </>
          )}
        </div>
        <div className="tf-detail__tile">
          <span className="body-sm tf-detail__label">Escalation rate</span>
          <span className="heading-md tf-detail__value">{fmtN(e.escalationPct)}%</span>
          <VersusLine team={`${fmtNum(team.escalationPct)}%`} versus={versusEsc(e, team)} />
        </div>
        <div className="tf-detail__tile">
          <span className="body-sm tf-detail__label">Ticket mix</span>
          <div className="tf-mix" role="img" aria-label={mixText}>
            {mix.filter(m => m.count > 0).map(m => (
              <div key={m.label} style={{ width: `${(m.count / (e.total || 1)) * 100}%`, background: m.color }} />
            ))}
          </div>
          <p className="body-sm tf-detail__vs">{mixText}</p>
        </div>
      </div>
    </div>
  )
}

// ─── The view ────────────────────────────────────────────────────────────────

function Stats({ data }: { data: EngineerData }) {
  const { team, byEngineer } = data
  const n = byEngineer.length
  const top = topShare(byEngineer, team.total)
  const range = daysRange(byEngineer)
  return (
    <div className="tf-trends__stats tf-trends__stats--4">
      <Stat
        highlight
        label={top.k === 2 ? 'Handled by the top 2' : 'Handled by the top engineer'}
        value={fmtN(top.pct)}
        unit="%"
        source={`${fmtN(top.count)} of ${s(team.total, 'ticket')}: ${names(top.top)}`}
      />
      <Stat label="Tickets per engineer" value={fmtN(n ? Math.round(team.total / n) : 0)} unit="tickets" source={`${s(team.total, 'ticket')} over ${s(n, 'engineer')}`} />
      <Stat label="Done" value={fmtNum(team.donePct)} unit="%" source={`${fmtN(team.done)} of ${s(team.total, 'ticket')}, whole team`} />
      <Stat
        label="Average days to resolve"
        value={range ? fmtRange(range) : '—'}
        unit={range ? 'days' : undefined}
        source={!range ? 'No ticket resolved yet'
          : range.min === range.max ? `Team, weighted: ${fmtNum(team.avgDays)} days.`
          : `Range across engineers. Team, weighted: ${fmtNum(team.avgDays)} days.`}
      />
    </div>
  )
}

export default function EngineersView({ data, period }: { data: EngineerData; period: Period }) {
  const [selected, setSelected] = useState<string | null>(null)
  const findings = decisionFindings(data, period)
  const picked = data.byEngineer.find(e => e.id === selected) ?? null
  const toggle = (id: string) => setSelected(cur => (cur === id ? null : id))

  const close = () => {
    const id = selected
    setSelected(null)
    if (id) document.getElementById(`eng-btn-${id}`)?.focus()
  }

  if (data.byEngineer.length === 0) {
    return (
      <EmptyState title="No engineer handled a ticket in this period" icon="users">
        Pick a longer period and try again.
      </EmptyState>
    )
  }

  return (
    <div className="tf-trends__body">
      <Stats data={data} />

      {findings.length > 0 && (
        <Section title="Needs a decision" takeaway={findingsTakeaway(findings.length)}>
          <div className="tf-grid tf-grid--2">
            {findings.map(f => (
              <DecisionCard key={f.key} eyebrow={f.eyebrow} icon={f.icon} alarm={f.alarm} title={f.title} text={f.text} action={f.action} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Workload and quality" takeaway={workloadTakeaway(data)}>
        <div className="tf-grid tf-grid--2-3">
          <ShareCard data={data} />
          <SpeedCard data={data} selected={selected} onToggle={toggle} />
        </div>
      </Section>

      <Section title="Engineer scorecard" takeaway="Sorted by tickets. Pick a row for that engineer's detail.">
        <Scorecard data={data} selected={selected} onToggle={toggle} />
        {picked && <EngineerDetail e={picked} data={data} onClose={close} />}
      </Section>
    </div>
  )
}

export function EngineersLoading() {
  return (
    <SkeletonGroup loading label="Loading engineers">
      <div className="flex flex-col gap-4">
        <Grid columns={{ base: 1, md: 2, lg: 4 }} gap={3}>
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="block" height={150} />)}
        </Grid>
        <Grid columns={{ base: 1, lg: 2 }} gap={3}>
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="block" height={180} />)}
        </Grid>
        <Skeleton variant="block" height={360} />
      </div>
    </SkeletonGroup>
  )
}

