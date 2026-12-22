'use client'

/**
 * Internal dashboard › General: the period's first half against its second half, where every ticket of the
 * period is now, and where the open backlog goes in Six-month backlog forecastunder each decision.
 * Report layout shared with the other tabs (ReportBlocks, `tf-*` rules); chart and card layout inline.
 *
 * Data: /api/admin/general, fetched by InternalDashboardClient (the head above the tabs needs it too).
 */
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { EmptyState, Grid, Icon, Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'
import { Note, Section } from '@/components/dashboard/ReportBlocks'
import { compactRange } from '@/app/(app)/dashboard/trends/findings'
import { fmtN } from '@/app/(app)/dashboard/trends/format'
import { businessDaysIn, monthEnd } from './build'
import { FlowChart, ForecastChart, Slope, fmtValue, type FlowKey } from './charts'
import { forecast } from './forecast'
import { decisionsSubtitle, kindLabel, partyDecisions, type PartyDecision } from './analyser'
import {
  SCENARIO_COLORS, compare, compareTakeaway, flowTakeaway, flowTitle, forecastTakeaway, halves, holdFlat, monthLong,
  scenarioCards, scenarioLabel, tally, type Metric, type MetricLink, type Period, type Verdict,
} from './model'
import type { GeneralData } from './types'

const CARD: CSSProperties = {
  padding: 'var(--space-4)', background: 'var(--surface-000)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)',
  display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', minWidth: 0,
}
const GRID = (min: number): CSSProperties => ({ display: 'grid', gap: 'var(--space-3)', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))` })

const VERDICT: Record<Verdict, { label: string; icon: 'arrow-down' | 'arrow-up' | 'minus'; color: string }> = {
  worse: { label: 'Worse', icon: 'arrow-down', color: 'var(--status-no)' },
  flat: { label: 'Flat', icon: 'minus', color: 'var(--ink-muted)' },
  better: { label: 'Better', icon: 'arrow-up', color: 'var(--brand-strong)' },
}

function TextLink({ link, onTab, children }: { link: MetricLink; onTab: (tab: string) => void; children?: ReactNode }) {
  const label = children ?? link.label
  if (link.href) return <NextLink href={link.href} className="body-sm tf-ulink" style={{ color: 'var(--brand-strong)' }}>{label}</NextLink>
  return (
    <button type="button" className="body-sm tf-ulink" onClick={() => onTab(link.tab!)}
      style={{ appearance: 'none', background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer', color: 'var(--brand-strong)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
      {label}
    </button>
  )
}

// ─── Half-on-half performance ──────────────────────────────────────────

function MetricCard({ m, onTab }: { m: Metric; onTab: (tab: string) => void }) {
  const v = VERDICT[m.verdict]
  const fmt = fmtValue(m.unit)
  return (
    <div style={CARD} className="print-avoid-break">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--space-2)' }}>
        <h3 className="label" style={{ margin: 0, color: 'var(--ink)' }}>{m.title}</h3>
        <span className="body-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: v.color }}>
          <Icon name={v.icon} size={14} />{v.label}
        </span>
      </div>
      <Slope a={m.a} b={m.b} aLabel={m.aLabel} bLabel={m.bLabel} format={fmt}
        ariaLabel={`${m.title}: ${fmt(m.a)} ${m.aLabel}, ${fmt(m.b)} ${m.bLabel}. ${v.label}.`} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--space-2)' }}>
        <span className="body-sm" style={{ color: 'var(--ink-muted)' }}>{m.note}</span>
        <span className="no-print"><TextLink link={m.link} onTab={onTab} /></span>
      </div>
    </div>
  )
}

const SIGNAL_ICON: Record<PartyDecision['signal'], 'triangle-alert' | 'clock' | 'list-checks' | 'users'> = {
  escalation: 'triangle-alert', promise: 'clock', backlog: 'list-checks', growth: 'users',
}

const ONE_LINE: CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }

/**
 * Partner action items: up to three subcontractors or design partners, each with its evidence and next step.
 * As tall as the metric cards (`height`); one line per fact, the full text on hover.
 */
function DecisionsPanel({ decisions, subtitle, style }: { decisions: PartyDecision[]; subtitle: string; style: CSSProperties }) {
  return (
    <div style={{ ...CARD, gap: 'var(--space-2)', overflow: 'hidden', ...style }} className="print-avoid-break">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--space-2)' }}>
        <h3 className="label" style={{ margin: 0, color: 'var(--ink)', flex: 'none' }}>Partner action items</h3>
        <span className="body-sm" style={{ color: 'var(--ink-muted)', ...ONE_LINE }} title={subtitle}>{subtitle}</span>
      </div>
      {decisions.length > 0 && (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minHeight: 0, overflowY: 'auto' }}>
          {decisions.map((d, i) => (
            <li key={d.key} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: '6px 0', borderTop: i ? '1px solid var(--line)' : undefined }}>
              <span aria-hidden="true" style={{
                flex: 'none', width: 30, height: 30, borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: d.alarm ? 'var(--status-no-subtle)' : 'var(--tile-teal-subtle)', color: d.alarm ? 'var(--status-no)' : 'var(--brand-strong)',
              }}>
                <Icon name={SIGNAL_ICON[d.signal]} size={16} />
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-2)', minWidth: 0 }}>
                  <span className="label" style={{ color: 'var(--ink)', ...ONE_LINE }}>{d.title}</span>
                  <span className="caption" style={{ color: 'var(--ink-muted)', flex: 'none' }}>{kindLabel(d.party)}</span>
                </span>
                <span className="body-sm" style={{ color: 'var(--ink-muted)', ...ONE_LINE }} title={d.facts.join(' · ')}>{d.facts.join(' · ')}</span>
              </div>
              <span className="no-print" style={{ flex: 'none' }}>
                <NextLink href={d.action.href} className="body-sm tf-ulink" style={{ color: 'var(--brand-strong)', whiteSpace: 'nowrap' }}>{d.action.label} →</NextLink>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Columns of the comparison grid from its width (4 wide, 3, 2, 1 narrow), and the height of its first card. */
function useGrid() {
  const ref = useRef<HTMLDivElement>(null)
  const [cols, setCols] = useState(3)
  const [cardHeight, setCardHeight] = useState<number | null>(null)
  useEffect(() => {
    const el = ref.current
    const first = el?.firstElementChild as HTMLElement | null
    if (!el || !first) return
    const ro = new ResizeObserver(() => {
      const w = el.getBoundingClientRect().width
      setCols(w >= 1180 ? 4 : w >= 900 ? 3 : w >= 600 ? 2 : 1)
      setCardHeight(first.getBoundingClientRect().height)
    })
    ro.observe(el)
    ro.observe(first)
    return () => ro.disconnect()
  }, [])
  return { ref, cols, cardHeight }
}

function CompareSection({ data, period, admin, onTab }: { data: GeneralData; period: Period; admin: boolean; onTab: (tab: string) => void }) {
  const { ref, cols, cardHeight } = useGrid()
  const h = halves(data, period)
  if (!h) {
    return (
      <Section title="Half-on-half performance" takeaway="This period has fewer than two complete months to compare. Pick a longer period.">
        <span />
      </Section>
    )
  }
  const metrics = compare(data, h)
  const t = tally(metrics)
  const panel = admin && data.parties.length ? partyDecisions(data, h) : null
  return (
    <section className="tf-sec">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
        <div className="tf-sec__head">
          <h2 className="heading-md">Half-on-half performance</h2>
          <p className="body-ui">{compareTakeaway(h)}</p>
        </div>
        <p className="label" style={{ margin: 0, display: 'flex', gap: 'var(--space-3)' }}>
          <span style={{ color: VERDICT.worse.color }}>{t.worse} worse</span>
          <span style={{ color: VERDICT.flat.color }}>{t.flat} flat</span>
          <span style={{ color: VERDICT.better.color }}>{t.better} better</span>
        </p>
      </div>
      <div ref={ref} style={{ display: 'grid', gap: 'var(--space-3)', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {metrics.map(m => <MetricCard key={m.key} m={m} onTab={onTab} />)}
        {panel && (
          // Fills the free slots after the six cards: the rest of the last row, or a whole row.
          <DecisionsPanel decisions={panel} subtitle={decisionsSubtitle(h, panel.length)}
            style={{
              gridColumn: `span ${metrics.length % cols === 0 ? cols : cols - (metrics.length % cols)}`,
              // As tall as a metric card, never taller: it must not stretch its row.
              ...(cardHeight ? { height: cardHeight, alignSelf: 'start' } : {}),
            }} />
        )}
      </div>
    </section>
  )
}

// ─── Where every ticket is now ───────────────────────────────────────────────

/** Ticket-list statuses behind each part of the flow. */
const FLOW_STATUS: Record<FlowKey, string | null> = {
  received: null,
  solvedL1: 'DONE',
  sentL2: 'ESCALATED_TO_L2,DONE_BY_L2',
  openL1: 'NOT_YET_STARTED,IN_PROGRESS,ON_HOLD,REOPENED',
  solvedL2: 'DONE_BY_L2',
  waitingL2: 'ESCALATED_TO_L2',
}

function FlowSection({ data, quick, period, admin }: { data: GeneralData; quick: string; period: Period; admin: boolean }) {
  const router = useRouter()
  const f = data.flow
  const resolved = f.solvedL1 + f.solvedL2
  const open = (key: FlowKey) => {
    const q = new URLSearchParams({ startDate: `${period.from},${period.to}` })
    const status = FLOW_STATUS[key]
    if (status) q.set('status', status)
    router.push(`/tickets?${q.toString()}`)
  }
  return (
    <Section title={flowTitle(quick, period)} takeaway={flowTakeaway(f)}>
      <div style={CARD} className="print-avoid-break">
        {f.received === 0 ? <Note>No tickets in this period.</Note> : (
          <>
            <div style={{ padding: 'var(--space-2) var(--space-2) 0' }}>
              <FlowChart flow={f} onOpen={admin ? open : undefined} ariaLabel={`${fmtN(f.received)} tickets received: ${fmtN(f.solvedL1)} solved at L1, ${fmtN(f.sentL2)} sent to L2 (${fmtN(f.solvedL2)} solved by L2, ${fmtN(f.waitingL2)} waiting), ${fmtN(f.openL1)} still open at L1.`} />
            </div>
            <Note>
              Band width is the number of tickets. Solved at L1 = {fmtN(resolved)} resolved minus the {fmtN(f.solvedL2)} solved by L2.
              {' '}Source: TicketFlow, {compactRange(period.from, period.to)}. Hover a band, or focus the chart and use the arrow keys, for its count{admin ? '; click it to open those tickets' : ''}.
            </Note>
          </>
        )}
      </div>
    </Section>
  )
}

// ─── Six-month backlog forecast─────────────────────────────────────────────────────

const workingDays = (ym: string) => businessDaysIn(`${ym}-01`, monthEnd(ym))

function DashSwatch({ color, dotted }: { color: string; dotted?: boolean }) {
  return dotted
    ? <span aria-hidden="true" style={{ width: 18, borderTop: `2px dotted ${color}`, display: 'inline-block' }} />
    : <span aria-hidden="true" style={{ width: 18, height: 2, display: 'inline-block', background: `repeating-linear-gradient(90deg, ${color} 0 6px, transparent 6px 10px)` }} />
}

function ForecastSection({ data, onTab }: { data: GeneralData; onTab: (tab: string) => void }) {
  const f = forecast(data, workingDays)
  if (!f) {
    return (
      <Section title="Six-month backlog forecast" takeaway="A projection needs at least six complete months of history.">
        <span />
      </Section>
    )
  }
  const cards = scenarioCards(f)
  const hold = holdFlat(f)
  const legendItem = (key: string, swatch: ReactNode, label: string) => (
    <span key={key} className="caption" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink)', fontWeight: 600 }}>{swatch}{label}</span>
  )
  return (
    <Section title="Six-month backlog forecast" takeaway={forecastTakeaway(f)}>
      <div style={CARD} className="print-avoid-break">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
          {legendItem('actual', <span aria-hidden="true" style={{ width: 18, height: 2, background: 'var(--ink)', display: 'inline-block' }} />, 'Actual')}
          {f.scenarios.map(s => legendItem(s.key, <DashSwatch color={SCENARIO_COLORS[s.key]} />, scenarioLabel(f, s.key)))}
          {legendItem('flat', <DashSwatch color="var(--ink)" dotted />, 'Held flat')}
          {f.range && legendItem('range', <span aria-hidden="true" style={{ width: 14, height: 10, borderRadius: 2, display: 'inline-block', background: 'color-mix(in oklab, var(--chart-4) 18%, transparent)' }} />, 'Likely range, as now')}
        </div>
        <ForecastChart f={f} ariaLabel={`Open backlog: actual since ${monthLong(f.actual[0].month)}, then projected for six months under each decision.`} />
        <Note>
          Each month: the trend since {monthLong(f.since)}, its usual seasonal dip or peak, and its Belgian working days, for tickets coming in and
          {' '}tickets closed. Each line assumes nothing else changes; the shaded range covers 8 in 10 outcomes as now. Hover or use the arrow keys to read a month.
        </Note>
      </div>
      <div style={GRID(220)}>
        <div className="print-avoid-break" style={{ ...CARD, background: 'var(--saffron)', borderColor: 'var(--saffron)', color: 'var(--on-saffron)', gap: 'var(--space-2)' }}>
          <span className="eyebrow" style={{ textTransform: 'uppercase', color: 'var(--on-saffron)' }}>Closure gap</span>
          <span className="display-xl" style={{ color: 'var(--on-saffron)', lineHeight: 1.1 }}>{hold.value}</span>
          <span className="label-lg" style={{ color: 'var(--on-saffron)' }}>{hold.unit}</span>
          <p className="body-sm" style={{ margin: 0, color: 'var(--on-saffron)' }}>{hold.text}</p>
        </div>
        {cards.map(c => (
          <div key={c.key} className="print-avoid-break" style={{ ...CARD, gap: 'var(--space-2)' }}>
            <DashSwatch color={SCENARIO_COLORS[c.key]} />
            <h3 className="label" style={{ margin: 0, color: 'var(--ink)' }}>{c.title}</h3>
            <p className="body-sm" style={{ margin: 0, color: 'var(--ink-muted)', flex: 1 }}>{c.text}</p>
            <span className="no-print"><TextLink link={c.link} onTab={onTab}>See {c.link.label}</TextLink></span>
          </div>
        ))}
      </div>
    </Section>
  )
}

// ─── The view ────────────────────────────────────────────────────────────────

export default function GeneralView({ data, quick, period, admin, onTab }: {
  data: GeneralData; quick: string; period: Period; admin: boolean; onTab: (tab: string) => void
}) {
  if (data.months.length === 0) {
    return <EmptyState title="No tickets yet" icon="chart-column">The General figures appear once tickets come in.</EmptyState>
  }
  return (
    <div className="tf-trends__body">
      <CompareSection data={data} period={period} admin={admin} onTab={onTab} />
      <FlowSection data={data} quick={quick} period={period} admin={admin} />
      <ForecastSection data={data} onTab={onTab} />
    </div>
  )
}

export function GeneralLoading() {
  return (
    <SkeletonGroup loading label="Loading the general figures">
      <div className="flex flex-col gap-4">
        <Grid columns={{ base: 1, md: 2, lg: 3 }} gap={3}>
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} variant="block" height={220} />)}
        </Grid>
        <Skeleton variant="block" height={420} />
        <Skeleton variant="block" height={360} />
      </div>
    </SkeletonGroup>
  )
}
