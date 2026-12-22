'use client'

/**
 * Internal dashboard › Escalation quality (ADMIN only): what happened to the L2 requests made in the period,
 * each engineer's credibility (all time) and how the reviewers decide. Data: /api/admin/escalation-quality.
 */
import { useEffect, useState } from 'react'
import NextLink from 'next/link'
import { Alert, Badge, BarChart, Button, Grid, Link, Skeleton, SkeletonGroup, Stat, Table, type TableColumn } from '@mdesign-solutions/ui'
import { ReportCard as Card, Section } from '@/components/dashboard/ReportBlocks'
import { compactRange } from '@/app/(app)/dashboard/trends/findings'
import { fmtN } from '@/app/(app)/dashboard/trends/format'
import { formatYmd } from '@/lib/time-frames'
import { escalationReasonLabel } from '@/lib/escalation-reasons'
import ReportHead, { periodWords } from '../ReportHead'
import type { QualityData, QualityResponse } from './build'

type Engineer = QualityData['engineers'][number]
type Reviewer = QualityData['reviewers'][number]

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null)

// ─── Head ────────────────────────────────────────────────────────────────────

export function QualityHead({ quick, from, to, onQuick }: { quick: string; from: string; to: string; onQuick: (key: string) => void }) {
  const range = !from || !to ? '' : quick === 'all' ? `All time, up to ${formatYmd(to)}.` : `${compactRange(from, to)}.`
  return (
    <ReportHead title="Escalation quality" admin quick={quick} onQuick={onQuick}
      line={`${range} Counts use the requests made in the period; credibility uses all requests, recent ones weighing more.`} />
  )
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

function ReasonCard({ rows }: { rows: QualityData['byReason'] }) {
  const none = rows.map(r => r.requests - r.valid - r.partly - r.notValid)
  return (
    <Card title="Verdicts by reason" sub="Each bar is the requests made for that reason, split by the verdict in force.">
      {rows.length === 0 ? <p className="body-sm tf-note">No requests in this period.</p> : (
        <BarChart
          title="Verdicts by reason"
          hideTitle
          orientation="horizontal"
          stacked
          showValues
          categories={rows.map(r => escalationReasonLabel(r.reason))}
          series={[
            { name: 'Valid', values: rows.map(r => r.valid), colorIndex: 0 },
            { name: 'Partly valid', values: rows.map(r => r.partly), colorIndex: 1 },
            { name: 'Not valid', values: rows.map(r => r.notValid), colorIndex: 2 },
            { name: 'No verdict', values: none, colorIndex: 3 },
          ]}
          formatValue={fmtN}
        />
      )}
    </Card>
  )
}

const num = <Row,>(key: keyof Row & string, header: string): TableColumn<Row> =>
  ({ key, header, align: 'end', mono: true, render: row => fmtN(row[key] as number) })

/** Phase 1 (routing not enforced): credibility is shown but still calibrating. */
function CredibilityLabel({ calibrating }: { calibrating: boolean }) {
  if (!calibrating) return <>Credibility</>
  return <span className="inline-flex items-center gap-2">Credibility <Badge variant="outline">Calibrating</Badge></span>
}

const engineerColumns = (calibrating: boolean): Array<TableColumn<Engineer>> => [
  {
    key: 'name', header: 'Engineer',
    render: e => <Link asChild><NextLink href={`/admin/escalation-record/${e.id}`}>{e.name}</NextLink></Link>,
  },
  {
    key: 'credibility', header: <CredibilityLabel calibrating={calibrating} />,
    render: e => e.band === 'notEnough'
      ? <span className="body-ui" style={{ color: 'var(--ink-muted)' }}>Not enough data</span>
      : <span className="data">{e.credibility.toFixed(2)} <span style={{ color: 'var(--ink-muted)' }}>· {Math.round(e.confidence * 100)}% confidence</span></span>,
  },
  num('requests', 'Requests'),
  num('valid', 'Valid'),
  num('partly', 'Partly valid'),
  num('notValid', 'Not valid'),
  num('late', 'Late'),
  num('reRequests', 'Re-requests'),
]

const REVIEWER_COLUMNS: Array<TableColumn<Reviewer>> = [
  { key: 'name', header: 'Reviewer', render: r => <span className="label">{r.name}</span> },
  num('decisions', 'Decisions'),
  num('valid', 'Valid'),
  num('partly', 'Partly valid'),
  num('notValid', 'Not valid'),
  num('wrongRoute', 'Valid, wrong route'),
  num('overturned', 'Overturned'),
]

// ─── The view ────────────────────────────────────────────────────────────────

function Body({ data, quick }: { data: QualityResponse; quick: string }) {
  const { totals, routeMatch } = data
  const words = periodWords(quick)
  const valid = totals.validRate == null ? null : Math.round(totals.validRate * 100)
  const match = pct(routeMatch.matched, routeMatch.compared)
  const decisions = data.reviewers.reduce((n, r) => n + r.decisions, 0)
  const overturned = data.reviewers.reduce((n, r) => n + r.overturned, 0)

  return (
    <div className="tf-trends__body">
      <div className="tf-trends__stats tf-trends__stats--4">
        <Stat label="L2 requests" value={fmtN(totals.requests)}
          source={`${fmtN(totals.approved)} approved, ${fmtN(totals.assigned)} assigned, ${fmtN(totals.solvedByReviewer)} solved by a reviewer, ${fmtN(totals.sentBack)} sent back`} />
        <Stat label="Valid rate" value={valid == null ? '—' : fmtN(valid)} unit={valid == null ? undefined : '%'}
          source={valid == null ? `No verdict yet ${words}` : 'Valid counts 1, partly valid ½, not valid 0'} />
        <Stat label="Pending" value={fmtN(totals.pending)} unit="requests"
          source={`${fmtN(totals.withdrawn)} withdrawn, ${fmtN(totals.solvedWhilePending)} solved while pending`} />
        <Stat label="Overdue" value={fmtN(totals.overdue)} unit="requests" source="Pending longer than the review deadline, in business hours" />
      </div>

      <Section title="Why engineers ask for L2" takeaway={`The verdict in force for the requests made ${words}, by the reason given.`}>
        <ReasonCard rows={data.byReason} />
      </Section>

      <Section title="Engineers" takeaway="Credibility is an all-time score from 0 to 1; the other columns count the period. Open a name for the full record.">
        <Table caption="Engineers with L2 requests" columns={engineerColumns(data.calibrating)} rows={data.engineers} density="compact"
          empty="No engineer has made an L2 request yet." />
      </Section>

      <Section title="Reviewers" takeaway={`${fmtN(decisions)} ${decisions === 1 ? 'decision' : 'decisions'}, ${fmtN(overturned)} overturned on contest.`}>
        <Grid columns={{ base: 1, lg: 4 }} gap={3}>
          <div className="lg:col-span-3">
            <Table caption="Reviewer decisions" columns={REVIEWER_COLUMNS} rows={data.reviewers} density="compact"
              empty="No decisions in this period." />
          </div>
          <Stat label="Route match" value={match == null ? '—' : fmtN(match)} unit={match == null ? undefined : '%'}
            source={`Phase 1 calibration: ${fmtN(routeMatch.matched)} of ${fmtN(routeMatch.compared)} decisions matched the suggested route`} />
        </Grid>
      </Section>
    </div>
  )
}

function Loading() {
  return (
    <SkeletonGroup loading label="Loading escalation quality">
      <div className="flex flex-col gap-4">
        <Grid columns={{ base: 1, md: 2, lg: 4 }} gap={3}>
          {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} variant="block" height={150} />)}
        </Grid>
        <Skeleton variant="block" height={280} />
        <Skeleton variant="block" height={220} />
      </div>
    </SkeletonGroup>
  )
}

/** The tab body. Mount it with a key of the period so a new period starts from the loading state. */
export default function QualityView({ from, to, quick }: { from: string; to: string; quick: string }) {
  const [data, setData] = useState<QualityResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!from || !to) return
    const ctrl = new AbortController()
    fetch(`/api/admin/escalation-quality?from=${from}&to=${to}`, { signal: ctrl.signal })
      .then(r => (r.ok ? (r.json() as Promise<QualityResponse>) : Promise.reject(new Error(String(r.status)))))
      .then(d => { setData(d); setFailed(false) })
      .catch(e => { if ((e as { name?: string })?.name !== 'AbortError') setFailed(true) })
    return () => ctrl.abort()
  }, [from, to, attempt])

  if (failed) {
    return (
      <Alert tone="danger" title="Could not load the escalation quality"
        action={<Button variant="secondary" size="sm" onClick={() => { setFailed(false); setData(null); setAttempt(a => a + 1) }}>Try again</Button>}>
        Something went wrong while loading the figures for this period.
      </Alert>
    )
  }
  if (!data) return <Loading />
  return <Body data={data} quick={quick} />
}
