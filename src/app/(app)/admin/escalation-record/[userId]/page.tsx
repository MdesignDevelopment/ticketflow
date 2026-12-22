import { notFound, redirect } from 'next/navigation'
import { Badge, Grid, Stat } from '@mdesign-solutions/ui'
import { auth } from '@/lib/auth'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { prisma } from '@/lib/prisma'
import PageHeader from '@/components/ui/PageHeader'
import { toScoredRequest } from '@/lib/escalation/request'
import { credibilityOf, teamRate } from '@/lib/escalation/credibility'
import { credibilityOverTime, explainRequest, lastMonthEnds, type ContestState } from '@/lib/escalation/history'
import { VERDICT_LABEL } from '@/lib/escalation/review-view'
import { escalationReasonLabel } from '@/lib/escalation-reasons'
import { CredibilityChart, RecordTable, type RecordRow } from './RecordClient'

const ACTION_LABEL: Record<string, string> = {
  PENDING: 'Waiting for review',
  APPROVED: 'Approved for L2',
  ASSIGNED: 'Assigned to an engineer',
  SOLVED_BY_REVIEWER: 'Solved by the reviewer',
  SENT_BACK: 'Sent back',
  WITHDRAWN: 'Withdrawn',
}
const SOURCE_LABEL: Record<string, string> = { REVIEWER: 'Reviewer', OUTCOME: 'Outcome', CONTEST: 'Contest' }
const CONTEST_LABEL: Record<ContestState, string> = {
  none: 'None', open: 'Open', settledChanged: 'Settled: changed', settledKept: 'Settled: kept',
}
const DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', day: '2-digit', month: '2-digit', year: 'numeric' })

/** One engineer's escalation record (ADMIN only): every request with its verdict, and the credibility behind the number. */
export default async function EscalationRecordPage({ params }: { params: Promise<{ userId: string }> }) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (role !== 'ADMIN') redirect('/dashboard')

  const { userId } = await params
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true } })
  if (!user || user.role !== 'ENGINEER') notFound()

  const [rows, settings] = await Promise.all([prisma.escalationRequest.findMany({
    select: {
      id: true, ticketId: true, requestedById: true, createdAt: true, selfApproved: true, state: true, contestedAt: true,
      reason: true, evidenceScore: true, late: true, autoWithdrawn: true, decisionNote: true,
      ticket: { select: { ticketNumber: true } },
      verdicts: { select: { verdict: true, source: true, weight: true, note: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
    },
  }), getDashboardSettings()])
  // Phase 1 (routing not enforced): credibility is visible to admins and marked as calibrating.
  const calibrating = settings.escEnforceRouting === 0
  const scored = rows.map(r => ({ row: r, scored: toScoredRequest(r) }))
  const all = scored.map(s => s.scored)
  const mine = scored.filter(s => s.row.requestedById === user.id)

  const now = new Date()
  const cred = credibilityOf(mine.map(s => s.scored), teamRate(all, now), now)
  const points = credibilityOverTime(mine.map(s => s.scored), all, lastMonthEnds(now))

  const table: RecordRow[] = mine
    .sort((a, b) => b.row.createdAt.getTime() - a.row.createdAt.getTime())
    .map(({ row, scored: s }) => {
      const x = explainRequest(s)
      const latestNote = [...row.verdicts].reverse().find(v => v.note)?.note
      return {
        id: row.id,
        ticketId: row.ticketId,
        ticketNumber: row.ticket.ticketNumber,
        date: DATE.format(row.createdAt),
        reason: escalationReasonLabel(row.reason),
        evidenceScore: row.evidenceScore,
        action: ACTION_LABEL[row.state] ?? row.state,
        verdict: x.verdict,
        verdictLabel: x.verdict ? VERDICT_LABEL[x.verdict as keyof typeof VERDICT_LABEL] : 'No verdict',
        source: x.source ? SOURCE_LABEL[x.source] ?? x.source : '–',
        note: row.decisionNote ?? latestNote ?? '–',
        contest: CONTEST_LABEL[x.contest],
        late: row.late,
        selfApproved: row.selfApproved,
        autoWithdrawn: row.autoWithdrawn,
      }
    })

  return (
    <div className="tf-page">
      <PageHeader title={`Escalation record · ${user.name}`} description="Every L2 request this engineer made, the verdict in force and how it counts toward the score." />
      <Grid columns={{ base: 1, md: 3 }} gap={4}>
        <Stat label={calibrating
          ? <span className="inline-flex items-center gap-2">Credibility <Badge variant="outline">Calibrating</Badge></span>
          : 'Credibility'} value={cred.band === 'notEnough' ? 'Not enough data' : cred.score.toFixed(2)}
          source={cred.band === 'notEnough' ? undefined : `${cred.counted} verdicts counted`} />
        <Stat label="Confidence" value={cred.confidence.toFixed(2)} />
        <Stat label="Requests" value={String(mine.length)} />
      </Grid>
      <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>Use only when confidence is 0.5 or more.</p>
      <CredibilityChart points={points} />
      <RecordTable rows={table} />
    </div>
  )
}
