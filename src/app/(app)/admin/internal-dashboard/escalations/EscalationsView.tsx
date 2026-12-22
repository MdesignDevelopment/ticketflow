'use client'

/**
 * Internal dashboard › Escalations ("Escalations to L2"): KPIs, "Needs a decision", flow through L2,
 * where escalations come from and how long they take. Report layout shared with Trends (ReportBlocks,
 * `tf-*` rules in globals.css).
 *
 * Data: /api/admin/escalations (tickets started in the period) for everyone with access, and /api/admin/l2
 * (the open L2 queue now, the last weeks, returns in the period) for ADMIN only. Without the L2 data
 * (EXTERN_PLUS, or when it fails) the parts built from it are left out.
 */
import { useEffect, useState, type ComponentProps } from 'react'
import NextLink from 'next/link'
import { Alert, Button, Grid, Icon, Skeleton, SkeletonGroup, Stat } from '@mdesign-solutions/ui'
import { DecisionCard, Note, ReportCard as Card, Section } from '@/components/dashboard/ReportBlocks'
import { LineChart, LegendItem, countAxis } from '@/app/(app)/dashboard/trends/TrendsCharts'
import { shareScale } from '@/app/(app)/dashboard/trends/TrendsTables'
import { compactRange, countWord, monthAxisLabels, monthName, monthTitle } from '@/app/(app)/dashboard/trends/findings'
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import { formatYmd } from '@/lib/time-frames'
import type { EscData, EscSubco } from '../types'
import type { L2Data, L2OldestRow } from '../l2/types'
import ReportHead, { periodWords } from '../ReportHead'
import QueueChart from './QueueChart'
import {
  OVER_14, TOP_SUBCOS, decisionFindings, durationTakeaway, flowTakeaway, gapRun, isHighRate, monthlySubtitle, oldBucket,
  openNow, queueAxis, queueChange, queueSubtitle, runLabel, sharePct, shortDay, sourcesTakeaway, subcoHref,
} from './findings'

type Delta = ComponentProps<typeof Stat>['delta']

// ─── Head ────────────────────────────────────────────────────────────────────

/** Eyebrow, title and period line; at the right the Period select and Export report (prints the page). */
export function EscalationsHead({ quick, from, to, admin, onQuick }: {
  quick: string; from: string; to: string; admin: boolean; onQuick: (key: string) => void
}) {
  const range = !from || !to ? '' : quick === 'all' ? `All time, up to ${formatYmd(to)}.` : `${compactRange(from, to)}.`
  return <ReportHead title="Escalations to L2" line={`${range}${admin ? ' Weekly figures use the Friday cut-off.' : ''}`} quick={quick} admin={admin} onQuick={onQuick} />
}

// ─── Small pieces ────────────────────────────────────────────────────────────

/** An 8px track with a fill; an optional tick marks a reference value on the same scale. */
function Track({ value, scale, color = 'var(--chart-1)', tick, onTint }: { value: number; scale: number; color?: string; tick?: number; onTint?: boolean }) {
  return (
    <div className="tf-bar__track" style={onTint ? { background: 'var(--surface-000)' } : undefined}>
      <div className="tf-bar__fill" style={{ width: `${Math.min(100, (value / (scale || 1)) * 100)}%`, background: color }} />
      {tick != null && <div className="tf-bar__tick" style={{ left: `${Math.min(100, (tick / (scale || 1)) * 100)}%` }} aria-hidden="true" />}
    </div>
  )
}

function Swatch({ color, hollow, box }: { color: string; hollow?: boolean; box?: boolean }) {
  return (
    <span
      className={`tf-legend__swatch${box ? ' tf-legend__swatch--box' : ''}${hollow ? ' tf-legend__swatch--hollow' : ''}`}
      style={hollow ? undefined : { background: color }}
      aria-hidden="true"
    />
  )
}

/** Label, bar and "count · share" rows (open queue by topic, time to close). */
function BarRows({ rows, total, label, size }: {
  rows: { label: string; count: number; muted?: boolean; strong?: boolean }[]
  total: number
  label: string
  /** md: topic rows (wide label column, 12px bars) · lg: time to close (narrow labels, 16px bars). */
  size: 'md' | 'lg'
}) {
  const scale = Math.max(1, ...rows.map(r => r.count))
  // Count and share in fixed-width cells so the "·" lines up from row to row.
  const digits = Math.max(1, ...rows.map(r => fmtN(r.count).length))
  return (
    <dl className={`tf-hbars tf-hbars--${size}`} aria-label={label}>
      {rows.map(r => (
        <div key={r.label} className="tf-hbars__row">
          <dt className="body-sm" style={r.muted ? { color: 'var(--ink-muted)' } : r.strong ? { fontWeight: 700 } : undefined}>{r.label}</dt>
          <dd>
            <Track value={r.count} scale={scale} color={r.muted ? 'var(--ink-muted)' : undefined} />
            <span className="data tf-hbars__value">
              <span className="tf-hbars__n" style={{ width: `${digits}ch` }}>{fmtN(r.count)}</span>
              {' · '}
              <span className="tf-hbars__p">{total > 0 ? Math.round((r.count / total) * 100) : 0}%</span>
            </span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

// ─── Flow through L2 ─────────────────────────────────────────────────────────

function MonthlyCard({ esc }: { esc: EscData }) {
  const { monthly } = esc
  const [hidden, setHidden] = useState<string[]>([])
  const toggle = (name: string) => setHidden(h => (h.includes(name) ? h.filter(x => x !== name) : h.length === 0 ? [name] : h))
  const points = monthly.map(m => ({ ...m, label: '' }))
  const run = gapRun(monthly)
  const axis = countAxis(Math.max(1, ...monthly.flatMap(m => [m.escalated, m.resolved])))
  const partial = monthly.find(m => m.partial)
  const sub = monthlySubtitle(monthly)
  return (
    <Card title="Escalated vs resolved by L2, per month" sub={sub}>
      {monthly.length === 0 ? <Note>No escalations in this period.</Note> : (
        <>
          <div className="tf-legend">
            <LegendItem color="var(--chart-1)" pressed={!hidden.includes('Escalated')} onToggle={() => toggle('Escalated')}>Escalated</LegendItem>
            <LegendItem color="var(--chart-2)" pressed={!hidden.includes('Resolved by L2')} onToggle={() => toggle('Resolved by L2')}>Resolved by L2</LegendItem>
          </div>
          <LineChart
            width={520}
            left={44}
            labels={monthAxisLabels(points)}
            titles={points.map(monthTitle)}
            hidden={hidden}
            series={[
              { name: 'Escalated', color: 'var(--chart-1)', values: monthly.map(m => m.escalated) },
              { name: 'Resolved by L2', color: 'var(--chart-2)', values: monthly.map(m => m.resolved) },
            ]}
            format={fmtN}
            note={i => {
              const gap = monthly[i].escalated - monthly[i].resolved
              return gap === 0 ? 'As many resolved as escalated' : gap > 0 ? `${fmtN(gap)} more escalated than resolved` : `${fmtN(-gap)} more resolved than escalated`
            }}
            yMin={0}
            yMax={axis.max}
            yStep={axis.step}
            yTick={v => fmtN(v)}
            partialLast={!!partial}
            band={run ? { from: run.from, to: run.to, label: `${runLabel(monthly, run)}: ${fmtN(run.escalated)} in, ${fmtN(run.resolved)} out` } : undefined}
            ariaLabel={`Tickets escalated to L2 and resolved by L2 per month. ${sub}`}
          />
          <Note>
            {partial ? `* ${monthName(partial.month)} in progress. ` : ''}
            Escalated counts tickets by the month they started; resolved by the month L2 closed them.
          </Note>
        </>
      )}
    </Card>
  )
}

function QueueCard({ l2 }: { l2: L2Data }) {
  const { weeks } = l2
  const last = weeks[weeks.length - 1]
  const known = weeks.map(w => w.open?.count).filter((v): v is number => v != null)
  const axis = queueAxis(known)
  const sub = queueSubtitle(weeks)
  const missing = weeks.some(w => !w.available)
  return (
    <Card title={`Open queue, last ${fmtN(weeks.length)} weeks`} sub={sub}>
      <div className="tf-legend">
        <span className="caption tf-legend__item"><Swatch color="var(--chart-1)" box />Escalated</span>
        <span className="caption tf-legend__item"><Swatch color="var(--chart-2)" box />Returned</span>
      </div>
      <QueueChart weeks={weeks} ariaLabel={`Tickets open at L2 at each Friday cut-off, and tickets escalated and returned per week. ${sub}`} />
      <Note>
        {axis.min > 0 ? `Open queue axis starts at ${fmtN(axis.min)}. ` : ''}
        {last?.partial && last.available
          ? `This week (from ${shortDay(last.monday)}): ${fmtN(last.escalated?.count ?? 0)} escalated, ${fmtN(last.returned?.count ?? 0)} returned so far.`
          : ''}
        {missing && l2.historyStart ? ` The status history starts on ${formatYmd(l2.historyStart.slice(0, 10))}; earlier weeks have no data.` : ''}
      </Note>
    </Card>
  )
}

// ─── Where escalations come from ─────────────────────────────────────────────

/** Names link to the subcontractor's escalations in the ticket list (ADMIN: EXTERN_PLUS can't open it). */
function SubcontractorTable({ esc, period, links }: { esc: EscData; period: { from: string; to: string }; links: boolean }) {
  const rows = esc.bySubcontractor
  const avg = esc.kpis.escalationRate
  const top = rows.slice(0, TOP_SUBCOS)
  const others = rows.slice(TOP_SUBCOS)
  const othersEsc = others.reduce((n, r) => n + r.escalated, 0)
  const escScale = shareScale(Math.max(0, ...rows.map(r => r.escalated)))
  const rateScale = shareScale(Math.max(avg, ...top.map(r => r.pct)))
  const cell = (bad: boolean) => (bad ? { background: 'var(--status-no-subtle)' } : undefined)

  const row = (r: EscSubco) => {
    const bad = isHighRate(r, avg)
    const tint = cell(bad)
    return (
      <tr key={r.name}>
        <td style={tint}>
          {r.name === '(Blank)'
            ? <span className="body-ui" style={{ color: 'var(--ink-muted)' }}>No subcontractor</span>
            : links
              ? <NextLink href={subcoHref(r, period)} className="body-ui tf-ulink">{r.name}</NextLink>
              : <span className="label">{r.name}</span>}
        </td>
        <td style={tint}>
          <div className="tf-bar">
            <Track value={r.escalated} scale={escScale} onTint={bad} />
            <span className="data tf-bar__value" style={{ width: 40 }}>{fmtN(r.escalated)}</span>
          </div>
        </td>
        <td className="is-end is-mono" style={tint}>{fmtNum(sharePct(r, rows))}%</td>
        <td className="is-end is-mono" style={tint}>{fmtN(r.total)}</td>
        <td style={tint}>
          <div className="tf-bar">
            <Track value={r.pct} scale={rateScale} tick={avg} onTint={bad} />
            <span className="data tf-bar__value" style={{ width: 44, ...(bad ? { color: 'var(--status-no)', fontWeight: 700 } : {}) }}>{fmtN(r.pct)}%</span>
            <span className="tf-flag" style={{ color: 'var(--status-no)', width: 16 }}>
              {bad && <Icon name="triangle-alert" size={16} label="At least twice the average rate" />}
            </span>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <div className="md-table-wrap">
      <table className="md-table tf-t tf-t--esc">
        <caption className="md-table__caption">
          Subcontractors <span className="body-sm" style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>· the dark tick marks the {fmtNum(avg)}% average rate</span>
        </caption>
        <thead>
          <tr>
            <th scope="col" style={{ width: '20%' }}>Subcontractor</th>
            <th scope="col" style={{ width: '30%' }}>Escalated</th>
            <th scope="col" className="is-end" style={{ width: '12%' }}>Share</th>
            <th scope="col" className="is-end" style={{ width: '12%' }}>Tickets</th>
            <th scope="col" style={{ width: '26%' }}>Escalation rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={5} className="md-table__empty">No escalations in this period.</td></tr>}
          {top.map(row)}
          {others.length > 0 && (
            <tr>
              <td className="body-ui" style={{ color: 'var(--ink-muted)' }}>{fmtN(others.length)} others</td>
              <td>
                <div className="tf-bar">
                  <Track value={othersEsc} scale={escScale} color="var(--ink-muted)" />
                  <span className="data tf-bar__value" style={{ width: 40 }}>{fmtN(othersEsc)}</span>
                </div>
              </td>
              <td className="is-end is-mono">{fmtNum(rows.length ? Math.round((othersEsc / rows.reduce((n, r) => n + r.escalated, 0)) * 1000) / 10 : 0)}%</td>
              <td className="is-end is-mono" style={{ color: 'var(--ink-muted)' }}>—</td>
              <td className="body-sm" style={{ color: 'var(--ink-muted)' }}>{fmtN(Math.max(...others.map(r => r.escalated)))} or fewer each</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function TopicCard({ l2 }: { l2: L2Data }) {
  const open = openNow(l2)
  return (
    <Card title="Open queue by topic" sub={`${fmtN(open)} open ${open === 1 ? 'escalation' : 'escalations'}. A ticket with several topics counts in each.`}>
      {open === 0 ? <Note>Nothing is waiting at L2.</Note> : (
        <BarRows
          label="Open escalations per topic"
          size="md"
          total={open}
          rows={l2.byTopic.map((t, i) => {
            const muted = t.label === 'Other topics' || t.label === 'No topic'
            return { label: t.label, count: t.count, muted, strong: i === 0 && !muted }
          })}
        />
      )}
    </Card>
  )
}

// ─── How long escalations take ───────────────────────────────────────────────

const SHOWN_OLDEST = 5
const AGE_COLORS: Record<string, string> = { short: 'var(--chart-3)', mid: 'var(--chart-1)', long: 'var(--chart-2)' }

function AgeCard({ l2 }: { l2: L2Data }) {
  const [all, setAll] = useState(false)
  const open = openNow(l2)
  const avg = l2.avgOpen.average
  const sub = `${fmtN(open)} open.${avg != null ? ` Average time at L2 so far: ${avg.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} business days.` : ''}`
  const share = (n: number) => (open > 0 ? Math.round((n / open) * 100) : 0)
  const rows: L2OldestRow[] = all ? l2.age.oldest : l2.age.oldest.slice(0, SHOWN_OLDEST)
  const more = l2.age.oldest.length > SHOWN_OLDEST
  const history = l2.historyStart ? formatYmd(l2.historyStart.slice(0, 10)) : null
  const unknown = l2.age.unknownSince
  return (
    <Card title="Age of the open queue" sub={sub}>
      {open === 0 ? <Note>Nothing is waiting at L2.</Note> : (
        <>
          <div className="tf-stack" role="img" aria-label={l2.age.buckets.map(b => `${b.label}: ${fmtN(b.count)}`).join(', ')}>
            {l2.age.buckets.filter(b => b.count > 0).map(b => (
              <div key={b.key} className="tf-stack__seg" style={{ width: `${(b.count / open) * 100}%`, background: AGE_COLORS[b.key] }} />
            ))}
          </div>
          <ul className="tf-keys">
            {l2.age.buckets.map(b => (
              <li key={b.key} className="body-sm">
                <Swatch color={AGE_COLORS[b.key]} box hollow={b.count === 0} />
                {b.label}: {fmtN(b.count)}{b.count > 0 ? ` (${share(b.count)}%)` : ''}
              </li>
            ))}
          </ul>
          <div className="tf-card__foot">
            <h4 className="label tf-sub">Oldest open escalations</h4>
            <div className="md-table-wrap">
              <table className="md-table tf-t">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '20%' }}>Ticket</th>
                    <th scope="col" style={{ width: '22%' }}>Partner</th>
                    <th scope="col">Topic</th>
                    <th scope="col" className="is-end" style={{ width: '18%' }}>At L2</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.id}>
                      <td><NextLink href={`/tickets/${r.id}`} className="data tf-ulink">{r.ticketNumber}</NextLink></td>
                      <td className="body-ui">{r.partner}</td>
                      <td className="body-ui" style={r.topic ? undefined : { color: 'var(--ink-muted)' }}>{r.topic ?? 'No topic'}</td>
                      <td className="is-end is-mono">{r.sinceKnown ? '' : '≥ '}{fmtN(r.ageDays)} d</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Note>
              Business days.
              {unknown > 0 && history ? ` ${fmtN(unknown)} ${unknown === 1 ? 'ticket was' : 'tickets were'} escalated before history starts (${history}), so ${unknown === 1 ? 'its' : 'their'} age is a minimum.` : ''}
              {more && (
                <>
                  {' '}
                  <button type="button" className="tf-textlink no-print" aria-expanded={all} onClick={() => setAll(a => !a)}>
                    {all ? `Show the ${SHOWN_OLDEST} oldest` : `See all ${fmtN(l2.age.oldest.length)}`}
                  </button>
                </>
              )}
            </Note>
          </div>
        </>
      )}
    </Card>
  )
}

function CloseCard({ esc, l2 }: { esc: EscData; l2: L2Data | null }) {
  const buckets = esc.resolutionBuckets
  const known = buckets.reduce((n, b) => n + b.count, 0)
  const biggest = Math.max(...buckets.map(b => b.count))
  const returned = l2?.headline.avgReturned.current ?? null
  return (
    <Card title="Time to close at L2" sub={`${fmtN(known)} resolved ${known === 1 ? 'escalation' : 'escalations'} with known dates.`}>
      {known === 0 ? <Note>No escalation was closed by L2 in this period.</Note> : (
        <BarRows
          label="Resolved escalations by time to close"
          size="lg"
          total={known}
          rows={buckets.map(b => ({ label: b.range, count: b.count, strong: b.count === biggest }))}
        />
      )}
      <dl className="tf-facts">
        <div><dt className="body-ui">Average time to close</dt><dd className="data">{esc.kpis.avgDaysToClose ? `${fmtNum(esc.kpis.avgDaysToClose)} days` : '—'}</dd></div>
        {returned && (
          <div>
            <dt className="body-ui">Average before return to L1</dt>
            <dd className="data">{returned.average == null ? '—' : `${fmtNum(returned.average)} business days`}</dd>
          </div>
        )}
        {returned && returned.excluded > 0 && (
          <div><dt className="body-ui">Not counted: no escalation date</dt><dd className="data">{fmtN(returned.excluded)} returned</dd></div>
        )}
      </dl>
    </Card>
  )
}

// ─── The view ────────────────────────────────────────────────────────────────

function Body({ esc, l2, quick, period, admin }: { esc: EscData; l2: L2Data | null; quick: string; period: { from: string; to: string }; admin: boolean }) {
  const { kpis } = esc
  const words = periodWords(quick)
  const findings = decisionFindings(esc, l2, period)
  const known = esc.resolutionBuckets.reduce((n, b) => n + b.count, 0)
  const over14 = esc.resolutionBuckets.find(b => b.sort === OVER_14)?.count ?? 0
  const closedPct = kpis.totalEscalated ? Math.round((kpis.resolvedByL2 / kpis.totalEscalated) * 100) : null

  let openStat
  if (l2) {
    const q = queueChange(l2)
    const diff = q ? q.to - q.from : 0
    const delta: Delta = q && diff !== 0
      ? { value: `${diff > 0 ? '+' : '−'}${fmtN(Math.abs(diff))}`, direction: diff > 0 ? 'up' : 'down', tone: diff > 0 ? 'danger' : 'success', label: `since ${shortDay(q.since)}` }
      : undefined
    const week = l2.weeks[l2.weeks.length - 1]
    openStat = <Stat highlight label="Open at L2" value={fmtN(openNow(l2))} unit="tickets" delta={delta} source={week ? `Now, week of ${formatYmd(week.monday)}` : undefined} />
  } else {
    openStat = <Stat highlight label="Still open at L2" value={fmtN(kpis.stillOpen)} unit="tickets" source={`of the escalations ${words}`} />
  }
  const old = l2 ? oldBucket(l2) : null
  const open = l2 ? openNow(l2) : 0

  return (
    <div className="tf-trends__body">
      <div className={`tf-trends__stats${l2 ? '' : ' tf-trends__stats--4'}`}>
        {openStat}
        <Stat label="Escalation rate" value={fmtNum(kpis.escalationRate)} unit="%" source={`${fmtN(kpis.totalEscalated)} of ${fmtN(kpis.totalInPeriod)} tickets ${words}`} />
        <Stat label="Closed by L2" value={closedPct == null ? '—' : fmtN(closedPct)} unit={closedPct == null ? undefined : '%'}
          source={`${fmtN(kpis.resolvedByL2)} of ${fmtN(kpis.totalEscalated)} escalations ${words}`} />
        <Stat label="Time to close at L2" value={kpis.avgDaysToClose ? fmtNum(kpis.avgDaysToClose) : '—'} unit={kpis.avgDaysToClose ? 'days' : undefined}
          source={known ? `Average. ${Math.round((over14 / known) * 100)}% take over 14 days.` : 'No escalation closed yet'} />
        {l2 && old && (
          <Stat label={l2.edges.long === 20 ? 'Older than a month' : `Older than ${fmtN(l2.edges.long)} business days`} value={fmtN(old.count)} unit="tickets"
            source={open ? `${Math.round((old.count / open) * 100)}% of the open L2 queue` : 'Nothing is waiting at L2'} />
        )}
      </div>

      {findings.length > 0 && (
        <Section title="Needs a decision" takeaway={`${countWord(findings.length)} ${findings.length === 1 ? 'finding' : 'findings'} from this period${admin ? ', each with the next step' : ''}.`}>
          <div className="tf-grid tf-grid--2">
            {findings.map(f => (
              <DecisionCard key={f.key} eyebrow={f.eyebrow} icon={f.icon} alarm={f.alarm} title={f.title} text={f.text}
                action={admin ? f.action : null} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Flow through L2" takeaway={flowTakeaway(esc.monthly)}>
        <div className={l2 ? 'tf-grid tf-grid--2' : 'tf-grid'}>
          <MonthlyCard esc={esc} />
          {l2 && <QueueCard l2={l2} />}
        </div>
      </Section>

      <Section title="Where escalations come from" takeaway={sourcesTakeaway(esc, l2)}>
        <div className={l2 ? 'tf-grid tf-grid--3-2' : 'tf-grid'}>
          <SubcontractorTable esc={esc} period={period} links={admin} />
          {l2 && <TopicCard l2={l2} />}
        </div>
      </Section>

      <Section title="How long escalations take" takeaway={durationTakeaway(esc, l2)}>
        <div className={l2 ? 'tf-grid tf-grid--2' : 'tf-grid'}>
          {l2 && <AgeCard l2={l2} />}
          <CloseCard esc={esc} l2={l2} />
        </div>
      </Section>
    </div>
  )
}

function Loading() {
  return (
    <SkeletonGroup loading label="Loading escalations">
      <div className="flex flex-col gap-4">
        <Grid columns={{ base: 1, md: 3, lg: 5 }} gap={3}>
          {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} variant="block" height={150} />)}
        </Grid>
        <Grid columns={{ base: 1, lg: 2 }} gap={3}>
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="block" height={180} />)}
        </Grid>
      </div>
    </SkeletonGroup>
  )
}

const getJson = <T,>(url: string, signal: AbortSignal): Promise<T> =>
  fetch(url, { signal }).then(r => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))))
const aborted = (e: unknown) => (e as { name?: string })?.name === 'AbortError'

/**
 * The tab body. Mount it with a key of the period so a new period starts from the loading state.
 * ADMIN gets the L2 figures too; the page waits for both, and shows what it has if only the L2 part fails.
 */
export default function EscalationsView({ from, to, quick, role }: { from: string; to: string; quick: string; role: string }) {
  const admin = role === 'ADMIN'
  const [esc, setEsc] = useState<EscData | null>(null)
  const [escFailed, setEscFailed] = useState(false)
  const [l2, setL2] = useState<L2Data | null>(null)
  const [l2Failed, setL2Failed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!from || !to) return
    const ctrl = new AbortController()
    getJson<EscData>(`/api/admin/escalations?from=${from}&to=${to}`, ctrl.signal)
      .then(d => { setEsc(d); setEscFailed(false) })
      .catch(e => { if (!aborted(e)) setEscFailed(true) })
    if (admin) {
      getJson<L2Data>(`/api/admin/l2?from=${from}&to=${to}`, ctrl.signal)
        .then(d => { setL2(d); setL2Failed(false) })
        .catch(e => { if (!aborted(e)) setL2Failed(true) })
    }
    return () => ctrl.abort()
  }, [from, to, admin, attempt])

  const retry = () => {
    setEsc(null); setEscFailed(false); setL2(null); setL2Failed(false)
    setAttempt(a => a + 1)
  }

  if (escFailed) {
    return (
      <Alert tone="danger" title="Could not load the escalations"
        action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
        Something went wrong while loading the figures for this period.
      </Alert>
    )
  }
  if (!esc || (admin && !l2 && !l2Failed)) return <Loading />
  return (
    <div className="flex flex-col gap-4">
      {l2Failed && (
        <Alert tone="warning" title="The L2 queue figures could not be loaded"
          action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
          The open queue, its age and topics are missing below. The other figures are complete.
        </Alert>
      )}
      <Body esc={esc} l2={l2} quick={quick} period={{ from, to }} admin={admin} />
    </div>
  )
}
