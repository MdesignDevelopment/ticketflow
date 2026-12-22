'use client'

/**
 * Internal dashboard › Performance: KPIs, "Needs a decision", weekly volume, and time to close by category.
 * Report layout shared with Trends, Escalations, Partners and Engineers (ReportBlocks, `tf-*` rules in globals.css).
 *
 * Data: /api/admin/performance for tickets started in the period, fetched by InternalDashboardClient (the head
 * above the tabs needs the weeks too). Bar and table layout is inline so it doesn't hinge on a stylesheet rebuild.
 */
import { useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { EmptyState, Grid, Skeleton, SkeletonGroup, Stat } from '@mdesign-solutions/ui'
import { DecisionCard, Note, ReportCard as Card, Section } from '@/components/dashboard/ReportBlocks'
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import type { PerfData } from '../types'
import WeeklyChart, { AVERAGE_COLOR, CAT2_COLOR, CAT3_COLOR, TICKETS_COLOR, type SeriesName } from './WeeklyChart'
import {
  chartSubtitle, closingShares, colorOf, decisionFindings, fastest, findingsTakeaway, fmtShare,
  outsizedShare, quietRun, recentWeeks, slowRatio, slowest, sundayOf, timeTakeaway, weeklyTakeaway, type Period, type Share,
} from './findings'

function Swatch({ color, line }: { color: string; line?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ display: 'inline-block', flex: 'none', background: color, ...(line ? { width: 16, height: 3, borderRadius: 2 } : { width: 10, height: 10, borderRadius: 2 }) }}
    />
  )
}

const LEGEND: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }
const LEGEND_ITEM: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)', color: 'var(--ink)' }

// ─── KPIs ────────────────────────────────────────────────────────────────────

function Stats({ data, quick }: { data: PerfData; quick: string }) {
  const { kpis, weeks } = data
  const sl = slowest(data)
  const f = fastest(data)
  const ratio = slowRatio(data)
  const recent = recentWeeks(weeks)
  const diff = recent ? Math.round(recent.avg - kpis.avgTicketsPerWeek) : 0
  return (
    <div className="tf-trends__stats tf-trends__stats--4">
      {sl ? (
        <Stat
          highlight
          label={`${sl.label} time to close`}
          value={fmtNum(sl.avgDays)}
          unit="days"
          source={`${ratio != null && ratio >= 2 && f ? `${fmtN(ratio)} times ${f.label} (${fmtNum(f.avgDays)} days). ` : ''}${fmtN(sl.tickets)} ${sl.tickets === 1 ? 'ticket' : 'tickets'}.`}
        />
      ) : <Stat highlight label="Time to close" value="—" source="No ticket closed yet" />}
      <Stat label="Average time to close" value={kpis.avgDaysToClose ? fmtNum(kpis.avgDaysToClose) : '—'} unit={kpis.avgDaysToClose ? 'days' : undefined}
        source="All closed tickets, all categories" />
      <Stat label="Tickets per week" value={fmtNum(kpis.avgTicketsPerWeek)} unit="average"
        source={`${fmtN(kpis.totalTickets)} tickets over ${fmtN(weeks.length)} ${weeks.length === 1 ? 'week' : 'weeks'}`} />
      {recent ? (
        <Stat
          label="Last 4 weeks"
          value={fmtN(Math.round(recent.avg))}
          unit="a week"
          delta={diff !== 0 ? {
            value: `${diff > 0 ? '+' : '−'}${fmtN(Math.abs(diff))}`,
            direction: diff > 0 ? 'up' : 'down',
            tone: diff > 0 ? 'warning' : 'neutral',
            label: `${diff > 0 ? 'above' : 'below'} the ${quick === 'year' ? 'yearly' : 'period'} average`,
          } : undefined}
          source={`Weeks ${fmtN(recent.first.week)} to ${fmtN(recent.last.week)}`}
        />
      ) : <Stat label="Last 4 weeks" value="—" source="Fewer than 4 complete weeks" />}
    </div>
  )
}

// ─── Weekly volume ───────────────────────────────────────────────────────────

const SERIES: { name: SeriesName; color: string; line?: boolean }[] = [
  { name: 'Tickets', color: TICKETS_COLOR },
  { name: '4-week average', color: AVERAGE_COLOR, line: true },
  { name: 'Category 2', color: CAT2_COLOR },
  { name: 'Category 3', color: CAT3_COLOR },
]

/** A legend entry that shows or hides its series; at least one series stays on. */
function LegendToggle({ name, color, line, pressed, onToggle }: { name: string; color: string; line?: boolean; pressed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="caption tf-legend__toggle"
      aria-pressed={pressed}
      onClick={onToggle}
      style={{
        ...LEGEND_ITEM, appearance: 'none', background: 'none', border: 0, cursor: 'pointer', font: 'inherit',
        padding: '2px var(--space-1)', margin: '-2px calc(-1 * var(--space-1))', borderRadius: 'var(--radius-sm)',
        ...(pressed ? {} : { color: 'var(--ink-muted)', textDecoration: 'line-through' }),
      }}
    >
      <span style={{ opacity: pressed ? 1 : 0.35, display: 'inline-flex' }}><Swatch color={color} line={line} /></span>
      {name}
    </button>
  )
}

function WeeklyCard({ data, admin }: { data: PerfData; admin: boolean }) {
  const router = useRouter()
  const { weeks, kpis } = data
  const [hidden, setHidden] = useState<SeriesName[]>([])
  const toggle = (name: SeriesName) =>
    setHidden(h => (h.includes(name) ? h.filter(x => x !== name) : h.length < SERIES.length - 1 ? [...h, name] : h))
  const quiet = quietRun(weeks)
  const partial = weeks.filter(w => w.partial)
  const legend = (
    <div style={LEGEND} role="group" aria-label="Show or hide series">
      {SERIES.map(sr => <LegendToggle key={sr.name} name={sr.name} color={sr.color} line={sr.line} pressed={!hidden.includes(sr.name)} onToggle={() => toggle(sr.name)} />)}
    </div>
  )
  const ex = weeks.length ? `${fmtN(kpis.totalTickets)} tickets over ${fmtN(weeks.length)} weeks, ${fmtNum(kpis.avgTicketsPerWeek)} a week on average.` : ''
  return (
    <Card title="Tickets received per week" sub={chartSubtitle(data)} aside={legend}>
      {weeks.length === 0 ? <Note>No tickets in this period.</Note> : (
        <>
          <WeeklyChart
            weeks={weeks}
            average={kpis.avgTicketsPerWeek}
            quiet={quiet}
            hidden={hidden}
            onOpen={admin ? w => router.push(`/tickets?${new URLSearchParams({ startDate: `${w.monday},${sundayOf(w)}` }).toString()}`) : undefined}
            ariaLabel={`Tickets received per week, with the 4-week average; below, Category 2 and 3 tickets per week. ${ex}`}
          />
          <Note>
            {partial.length > 0 && `${partial.length === 1 ? 'Week' : 'Weeks'} ${partial.map(w => fmtN(w.week)).join(' and ')} ${partial.length === 1 ? 'is' : 'are'} partial and shown lighter. `}
            Source: TicketFlow, tickets received. Hover a week, or focus the chart and use the arrow keys, to read it{admin ? '; click it to open its tickets' : ''}. Click a legend entry to hide or show it.
          </Note>
        </>
      )}
    </Card>
  )
}

// ─── Time to close, by category ──────────────────────────────────────────────

function ShareBar({ title, shares, value, strong }: { title: string; shares: Share[]; value: (x: Share) => number; strong?: string }) {
  const shown = shares.filter(x => value(x) > 0)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <h4 className="label" style={{ margin: 0, color: 'var(--ink)' }}>{title}</h4>
      <div role="img" aria-label={`${title}: ${shares.map(x => `${x.label} ${fmtShare(value(x))}%`).join(', ')}`}
        style={{ display: 'flex', gap: 2, height: 28, borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
        {shown.map(x => <div key={x.key} style={{ flexGrow: value(x), flexBasis: 0, minWidth: 3, background: x.color }} />)}
      </div>
      <p className="body-sm" style={{ margin: 0, color: 'var(--ink-muted)' }}>
        {shares.map((x, i) => (
          <span key={x.key}>
            {i > 0 && ' · '}
            <span style={x.key === strong ? { color: 'var(--ink)', fontWeight: 700 } : undefined}>{x.label}: {fmtShare(value(x))}%</span>
          </span>
        ))}
      </p>
    </div>
  )
}

function ClosingTimeCard({ data }: { data: PerfData }) {
  const shares = closingShares(data)
  const o = outsizedShare(data)
  return (
    <Card title="Where the closing time goes" sub="Share of tickets against share of all days spent closing them.">
      {shares.length === 0 ? <Note>No tickets in this period.</Note> : (
        <>
          <ShareBar title="Tickets" shares={shares} value={x => x.ticketsPct} />
          <ShareBar title="Days spent closing" shares={shares} value={x => x.daysPct} strong={o?.key} />
          <Note>Days spent = closed tickets × average days to close.</Note>
        </>
      )}
    </Card>
  )
}

function CategoryTable({ data }: { data: PerfData }) {
  const rows = data.byCategory.filter(c => c.tickets > 0 || c.closed > 0)
  const total = rows.reduce((n, c) => n + c.tickets, 0)
  const flagged = outsizedShare(data)?.key
  const sl = slowest(data)
  const skewed = sl && sl.medianBusinessDays != null && sl.avgDays > Math.max(2, sl.medianBusinessDays * 2)
  const dash = <span style={{ color: 'var(--ink-muted)' }}>—</span>
  return (
    <div className="tf-card print-avoid-break" style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <div style={{ padding: 'var(--space-3) var(--space-4)' }}>
        <h3 className="heading-sm" style={{ margin: 0, color: 'var(--ink)' }}>Categories</h3>
      </div>
      <div className="md-table-wrap" style={{ border: 0, borderTop: '1px solid var(--line)', borderRadius: 0 }}>
        <table className="md-table tf-t" style={{ minWidth: 600 }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '22%' }}>Category</th>
              <th scope="col" className="is-end" style={{ width: '13%' }}>Tickets</th>
              <th scope="col" className="is-end" style={{ width: '11%' }}>Share</th>
              <th scope="col" className="is-end" style={{ width: '18%' }}>Average days</th>
              <th scope="col" className="is-end" style={{ width: '17%' }}>Typical days</th>
              <th scope="col" className="is-end" style={{ width: '19%' }}>Within promise</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="md-table__empty">No tickets in this period.</td></tr>}
            {rows.map(c => {
              const bad = (c.category ?? 'none') === flagged
              const tint: CSSProperties | undefined = bad ? { background: 'var(--status-no-subtle)' } : undefined
              const fig: CSSProperties = { ...tint, height: 44, ...(bad ? { color: 'var(--status-no)', fontWeight: 700 } : {}) }
              return (
                <tr key={c.category ?? 'none'}>
                  <th scope="row" className="body-ui tf-t__rowhead" style={{ ...tint, height: 44, ...(bad ? { fontWeight: 700 } : {}), ...(c.category ? {} : { color: 'var(--ink-muted)' }) }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}><Swatch color={colorOf(c)} />{c.label}</span>
                  </th>
                  <td className="is-end is-mono" style={{ ...tint, height: 44 }}>{fmtN(c.tickets)}</td>
                  <td className="is-end is-mono" style={{ ...tint, height: 44 }}>{fmtShare(total ? (c.tickets / total) * 100 : 0)}%</td>
                  <td className="is-end is-mono" style={fig}>{c.closed ? fmtNum(c.avgDays) : dash}</td>
                  <td className="is-end is-mono" style={fig}>{c.medianBusinessDays != null ? fmtNum(c.medianBusinessDays) : dash}</td>
                  <td className="is-end is-mono" style={fig}>{c.withinPromisePct != null ? `${fmtNum(c.withinPromisePct)}%` : dash}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="body-sm tf-note" style={{ margin: 0, padding: 'var(--space-3) var(--space-4)', color: 'var(--ink-muted)', borderTop: '1px solid var(--line)' }}>
        Average days: calendar days, all closed tickets. Typical days: business days, the median, outliers left out.
        Within promise: closed in {fmtN(data.promiseDays)} business {data.promiseDays === 1 ? 'day' : 'days'} or less.
        {skewed ? ' A few very slow tickets pull the average far above the median.' : ''}
      </p>
    </div>
  )
}

// ─── The view ────────────────────────────────────────────────────────────────

export default function PerformanceView({ data, quick, period, admin }: { data: PerfData; quick: string; period: Period; admin: boolean }) {
  if (data.kpis.totalTickets === 0) {
    return (
      <EmptyState title="No tickets in this period" icon="chart-column">
        Pick a longer period and try again.
      </EmptyState>
    )
  }
  const findings = decisionFindings(data, quick, period)
  return (
    <div className="tf-trends__body">
      <Stats data={data} quick={quick} />

      {findings.length > 0 && (
        <Section title="Needs a decision" takeaway={findingsTakeaway(findings.length, admin)}>
          <div className="tf-grid" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${findings.length > 2 ? 280 : 360}px, 1fr))` }}>
            {findings.map(f => (
              <DecisionCard key={f.key} eyebrow={f.eyebrow} icon={f.icon} alarm={f.alarm} title={f.title} text={f.text} action={admin ? f.action : null} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Weekly volume" takeaway={weeklyTakeaway(data)}>
        <WeeklyCard data={data} admin={admin} />
      </Section>

      <Section title="Time to close, by category" takeaway={timeTakeaway(data)}>
        <div className="tf-grid tf-grid--2-3" style={{ alignItems: 'start' }}>
          <ClosingTimeCard data={data} />
          <CategoryTable data={data} />
        </div>
      </Section>
    </div>
  )
}

export function PerformanceLoading() {
  return (
    <SkeletonGroup loading label="Loading performance">
      <div className="flex flex-col gap-4">
        <Grid columns={{ base: 1, md: 2, lg: 4 }} gap={3}>
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="block" height={150} />)}
        </Grid>
        <Grid columns={{ base: 1, lg: 3 }} gap={3}>
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} variant="block" height={220} />)}
        </Grid>
        <Skeleton variant="block" height={420} />
      </div>
    </SkeletonGroup>
  )
}
