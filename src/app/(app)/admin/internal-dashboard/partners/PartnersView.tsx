'use client'

/**
 * Internal dashboard › Partners ("Subcontractors and design partners"): KPIs, "Needs a decision", who raises
 * the tickets, Shared design partners, and the Subcontractor–design partner matrix matrix.
 * Report layout shared with Trends, Escalations and Engineers (ReportBlocks, `tf-*` rules in globals.css).
 *
 * Data: /api/admin/partners for tickets started in the period; spellings merged in ./findings.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import NextLink from 'next/link'
import { Alert, Button, EmptyState, Grid, Skeleton, SkeletonGroup, Stat, Table, type TableColumn } from '@mdesign-solutions/ui'
import { DecisionCard, Note, ReportCard as Card, Section } from '@/components/dashboard/ReportBlocks'
import { countWord } from '@/app/(app)/dashboard/trends/findings'
import { fmtN } from '@/app/(app)/dashboard/trends/format'
import type { PartnerData } from '../types'
import {
  MAX_SHARED, buildModel, complexitySubject, decisionFindings, knownPartners, knownSubcos, otherSubcos, ownShare,
  partnersSource, raisersTakeaway, sharedPartners, sharedTakeaway, ticketsHref, topShare, topSubcos,
  type Model, type Period, type Subco,
} from './findings'

const OWN = 'var(--chart-1)'
const OTHER = 'var(--chart-2)'

function Swatch({ color }: { color: string }) {
  return <span className="tf-legend__swatch tf-legend__swatch--box" style={{ background: color }} aria-hidden="true" />
}

/** "Alphatelecom" → "Alphatel…" in the one-line partner list; the full list is in the cell's title. */
const clip = (name: string) => (name.length > 10 ? `${name.slice(0, 8)}…` : name)
const linksText = (x: Subco, full = false) => (x.links.length === 1
  ? `${x.links[0].name} only`
  : x.links.map(l => `${full ? l.name : clip(l.name)} ${fmtN(l.count)}`).join(' · '))

// Bar layout inline (with the tf-* classes for print and overrides), so the charts never hinge on a stylesheet rebuild.
const BAR: CSSProperties = { display: 'flex', gap: 2, height: 14 }
const SEG: CSSProperties = { height: '100%', flex: 'none', borderRadius: 2 }
const ONE_LINE: CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 0 }

// ─── Ticket volume by subcontractor ──────────────────────────────────────────────────

function RaisersTable({ m, period, links }: { m: Model; period: Period; links: boolean }) {
  const top = topSubcos(m)
  const others = otherSubcos(m)
  const othersTotal = others.reduce((n, x) => n + x.total, 0)
  const scale = Math.max(1, othersTotal, ...top.map(x => x.total))
  const flagged = complexitySubject(m)?.key
  const w = (n: number) => `${(n / scale) * 100}%`

  return (
    <div className="tf-card tf-tcard print-avoid-break" style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <div className="tf-card__top" style={{ padding: 'var(--space-3) var(--space-4)', alignItems: 'center' }}>
        <h3 className="heading-sm" style={{ margin: 0, color: 'var(--ink)' }}>Tickets by subcontractor</h3>
        <div className="tf-legend">
          <span className="caption tf-legend__item"><Swatch color={OWN} />Own designs</span>
          <span className="caption tf-legend__item"><Swatch color={OTHER} />Other partners&apos; designs</span>
        </div>
      </div>
      <div className="md-table-wrap" style={{ border: 0, borderTop: '1px solid var(--line)', borderRadius: 0 }}>
        <table className="md-table tf-t tf-t--ptn" style={{ minWidth: 760, tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '14%' }}>Subcontractor</th>
              <th scope="col" style={{ width: '36%' }}>Tickets</th>
              <th scope="col" className="is-end" style={{ width: '8%' }}>Total</th>
              <th scope="col" style={{ width: '42%' }}>Design partners</th>
            </tr>
          </thead>
          <tbody>
            {top.map(x => {
              const tint = x.key === flagged ? { background: 'var(--status-no-subtle)' } : undefined
              const other = x.total - x.own
              return (
                <tr key={x.key}>
                  <td style={tint}>
                    {links
                      ? <NextLink href={ticketsHref([x], period)} className="label tf-ulink">{x.name}</NextLink>
                      : <span className="label">{x.name}</span>}
                  </td>
                  <td style={tint}>
                    <div className="tf-own" style={BAR} role="img" aria-label={`${x.name}: ${fmtN(x.own)} on own designs, ${fmtN(other)} on other partners' designs`}>
                      {x.own > 0 && <div style={{ ...SEG, width: w(x.own), background: OWN }} />}
                      {other > 0 && <div style={{ ...SEG, width: w(other), background: OTHER }} />}
                    </div>
                  </td>
                  <td className="is-end is-mono" style={{ ...tint, fontWeight: 700 }}>{fmtN(x.total)}</td>
                  <td className="body-sm" style={{ ...tint, ...ONE_LINE }} title={linksText(x, true)}>{linksText(x)}</td>
                </tr>
              )
            })}
            {others.length > 0 && (
              <tr>
                <td className="body-ui" style={{ color: 'var(--ink-muted)' }}>{fmtN(others.length)} {others.length === 1 ? 'other' : 'others'}</td>
                <td>
                  <div className="tf-own" style={BAR} role="img" aria-label={`${fmtN(others.length)} others: ${fmtN(othersTotal)} tickets`}>
                    <div style={{ ...SEG, width: w(othersTotal), background: 'var(--ink-muted)' }} />
                  </div>
                </td>
                <td className="is-end is-mono" style={{ fontWeight: 700 }}>{fmtN(othersTotal)}</td>
                <td className="body-sm" style={{ color: 'var(--ink-muted)', ...ONE_LINE }}>
                  {others.length === 1 ? linksText(others[0]) : `About ${fmtN(Math.round(othersTotal / others.length))} tickets each on average`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── Shared design partners ────────────────────────

function SharedCard({ m }: { m: Model }) {
  const shared = sharedPartners(m).slice(0, MAX_SHARED)
  const scale = Math.max(1, ...shared.map(p => p.total))
  return (
    <Card title="Tickets per design partner, by subcontractor" sub={`From the top ${fmtN(topSubcos(m).length)} subcontractors. Each block is one subcontractor.`}>
      {shared.length === 0 ? <Note>Every design partner reaches us through one subcontractor.</Note> : (
        <ul className="tf-pbars" style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-5) var(--space-6)' }}>
          {shared.map(p => {
            const detail = p.subcos.map(l => `${l.name} ${fmtN(l.count)}`).join(' · ')
            return (
              <li key={p.key} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', minWidth: 0 }}>
                <div className="tf-pbars__head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--space-2)', color: 'var(--ink)' }}>
                  <span className="label">{p.name}</span>
                  <span className="data">{fmtN(p.total)}</span>
                </div>
                <div className="tf-pbars__bar" style={{ display: 'flex', gap: 2, height: 20, width: `${(p.total / scale) * 100}%` }} role="img" aria-label={`${p.name}: ${detail}`}>
                  {p.subcos.map(l => <div key={l.key} style={{ flexGrow: l.count, flexBasis: 0, minWidth: 2, background: 'var(--chart-1)' }} />)}
                </div>
                <p className="body-sm tf-note">{detail}</p>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

// ─── Subcontractor–design partner matrix ──────────────────────────────────────────

interface MatrixRow { key: string; subco: string; counts: number[]; total: number; isTotal: boolean }

const short = (v: string, max: number) => (v.length > max ? v.slice(0, max - 1) + '…' : v)

/** A matrix cell tinted by volume: tile-teal at up to 90 %, light text once the tint is strong. */
function HeatCell({ count, max, title, strong }: { count: number; max: number; title?: string; strong?: boolean }) {
  if (!count) return null
  if (strong) return <span className="data" style={{ fontWeight: 700 }}>{fmtN(count)}</span>
  const intensity = 0.12 + (count / max) * 0.78
  return (
    <span
      title={title}
      className="data"
      style={{
        display: 'block',
        padding: '2px var(--space-1)',
        borderRadius: 'var(--radius-sm)',
        fontWeight: 700,
        background: `color-mix(in srgb, var(--tile-teal) ${Math.round(intensity * 100)}%, transparent)`,
        color: intensity > 0.55 ? 'var(--on-tile-teal)' : 'var(--ink)',
      }}
    >
      {count}
    </span>
  )
}

function Matrix({ m }: { m: Model }) {
  const partners = m.partners
  const cell = (x: Subco, pk: string) => x.links.find(l => l.key === pk)?.count ?? 0
  const max = Math.max(1, ...m.subcos.flatMap(x => x.links.map(l => l.count)))
  const rows: MatrixRow[] = m.subcos.map(x => ({ key: x.key, subco: x.name, counts: partners.map(p => cell(x, p.key)), total: x.total, isTotal: false }))
  if (rows.length) rows.push({ key: '__total__', subco: 'Total', counts: partners.map(p => p.total), total: m.total, isTotal: true })

  const columns: TableColumn<MatrixRow>[] = [
    {
      key: 'subco',
      header: 'Subco ╲ Partner',
      render: r => r.isTotal
        ? <span className="eyebrow uppercase text-ink-muted">Total</span>
        : <span title={r.subco} style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{short(r.subco, 14)}</span>,
    },
    ...partners.map((p, pi): TableColumn<MatrixRow> => ({
      key: `p${pi}`,
      header: <span title={p.name} style={{ whiteSpace: 'nowrap' }}>{short(p.name, 9)}</span>,
      align: 'center',
      render: r => <HeatCell count={r.counts[pi]} max={max} strong={r.isTotal} title={`${r.subco} + ${p.name}: ${r.counts[pi]} tickets`} />,
    })),
    { key: 'total', header: 'Total', align: 'end', render: r => <span className="data" style={{ fontWeight: 700 }}>{fmtN(r.total)}</span> },
  ]

  return <Table<MatrixRow> density="compact" rowKey="key" rows={rows} columns={columns} empty="No tickets in this period" />
}

// ─── The view ────────────────────────────────────────────────────────────────

function Stats({ m }: { m: Model }) {
  const top = topShare(m, 3)
  const subcos = knownSubcos(m)
  const known = subcos.reduce((n, x) => n + x.total, 0)
  const own = ownShare(m)
  return (
    <div className="tf-trends__stats tf-trends__stats--4">
      <Stat
        highlight
        label={`Raised by the top ${fmtN(top.top.length)}`}
        value={fmtN(top.pct)}
        unit="%"
        source={`${fmtN(top.count)} of ${fmtN(m.total)} tickets: ${top.top.map(x => x.name).join(', ')}`}
      />
      <Stat label="Subcontractors" value={fmtN(subcos.length)} unit="active"
        source={`${fmtN(subcos.length ? Math.round(known / subcos.length) : 0)} tickets each on average`} />
      <Stat label="Design partners" value={fmtN(knownPartners(m).length)} unit="real" source={partnersSource(m)} />
      <Stat label="Own design work" value={fmtN(own.pct)} unit="%" source={`Top ${fmtN(own.n)} subcontractors, tickets on their own designs`} />
    </div>
  )
}

function Body({ data, period, admin }: { data: PartnerData; period: Period; admin: boolean }) {
  const m = buildModel(data)
  if (m.total === 0) {
    return (
      <EmptyState title="No tickets in this period" icon="users">
        Pick a longer period and try again.
      </EmptyState>
    )
  }
  const findings = decisionFindings(m, period)
  const shared = sharedPartners(m)

  return (
    <div className="tf-trends__body">
      <Stats m={m} />

      {findings.length > 0 && (
        <Section title="Needs a decision" takeaway={`${countWord(findings.length)} ${findings.length === 1 ? 'finding' : 'findings'} from this period${admin ? ', each with the next step' : ''}.`}>
          <div className="tf-grid tf-grid--2">
            {findings.map(f => (
              <DecisionCard key={f.key} eyebrow={f.eyebrow} icon={f.icon} alarm={f.alarm} title={f.title} text={f.text} action={admin ? f.action : null} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Ticket volume by subcontractor" takeaway={raisersTakeaway(m)}>
        <RaisersTable m={m} period={period} links={admin} />
      </Section>

      <Section title="Shared design partners" takeaway={sharedTakeaway(shared)}>
        <SharedCard m={m} />
      </Section>

      <Section title="Subcontractor–design partner matrix" takeaway="Ticket count per combination. A darker cell means more tickets; every subcontractor and partner is shown.">
        <Matrix m={m} />
      </Section>
    </div>
  )
}

function Loading() {
  return (
    <SkeletonGroup loading label="Loading partners">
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

/** The tab body. Mount it with a key of the period so a new period starts from the loading state. */
export default function PartnersView({ from, to, role }: { from: string; to: string; role: string }) {
  const [data, setData] = useState<PartnerData | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!from || !to) return
    const ctrl = new AbortController()
    fetch(`/api/admin/partners?from=${from}&to=${to}`, { signal: ctrl.signal })
      .then(r => (r.ok ? (r.json() as Promise<PartnerData>) : Promise.reject(new Error(String(r.status)))))
      .then(d => { setData(d); setFailed(false) })
      .catch(e => { if ((e as { name?: string })?.name !== 'AbortError') setFailed(true) })
    return () => ctrl.abort()
  }, [from, to, attempt])

  if (failed) {
    return (
      <Alert tone="danger" title="Could not load the partner figures"
        action={<Button variant="secondary" size="sm" onClick={() => { setFailed(false); setData(null); setAttempt(a => a + 1) }}>Try again</Button>}>
        Something went wrong while loading the figures for this period.
      </Alert>
    )
  }
  if (!data) return <Loading />
  return <Body data={data} period={{ from, to }} admin={role === 'ADMIN'} />
}
