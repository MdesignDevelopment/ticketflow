import { redirect } from 'next/navigation'
import { Card } from '@mdesign-solutions/ui'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import PageHeader from '@/components/ui/PageHeader'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { businessHoursBetween } from '@/lib/business-hours'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { escalationReasonLabel } from '@/lib/escalation-reasons'
import { isOverdue } from '@/lib/escalation/routing'
import { adminVerdictError, settleError } from '@/lib/escalation/decision'
import { reviewerOf } from '@/lib/escalation/reviewers.server'
import { ROUTE_LABEL, canDecide, formatBusinessHours, sortQueue } from '@/lib/escalation/review-view'
import { ContestTable, PendingTable, VerdictTable, type ContestRow, type PendingRow, type VerdictRow } from './ReviewTables'

const people = { select: { engineerId: true, coEngineers: { select: { id: true } } } } as const
const ticketPeople = (t: { engineerId: string; coEngineers: { id: string }[] }) => ({
  engineerId: t.engineerId,
  coEngineerIds: t.coEngineers.map(c => c.id),
})

/** The review queue: pending L2 requests for admins and allowed reviewers. No credibility on this page. */
export default async function ReviewPage() {
  const session = await auth()
  const reviewer = await reviewerOf((session?.user as { id?: string } | undefined)?.id)
  if (!reviewer) redirect('/dashboard')

  const settings = await getDashboardSettings()
  const [pending, needsVerdict, contests] = await Promise.all([
    prisma.escalationRequest.findMany({
      where: { state: 'PENDING', ticket: { archivedAt: null } },
      select: {
        id: true, createdAt: true, reason: true, evidenceScore: true, suggestedRoute: true, urgent: true, requestedById: true,
        requestedBy: { select: { name: true } },
        ticket: { select: { ticketNumber: true, ...people.select } },
      },
    }),
    // Approved requests picked for a check (sampled, or closed at L1 after L2) that nobody gave a verdict yet.
    reviewer.isAdmin
      ? prisma.escalationRequest.findMany({
          where: {
            state: 'APPROVED',
            // A self-approved request never counts, so it needs no verdict.
            selfApproved: false,
            OR: [{ sampled: true }, { needsAdminVerdict: true }],
            verdicts: { none: { source: 'REVIEWER' } },
          },
          select: {
            id: true, reason: true, sampled: true, decidedAt: true, createdAt: true, requestedById: true,
            requestedBy: { select: { name: true } },
            ticket: { select: { ticketNumber: true, ...people.select } },
          },
          orderBy: { createdAt: 'asc' },
        })
      : [],
    // Contested decisions waiting for another admin to settle them.
    reviewer.isAdmin
      ? prisma.escalationRequest.findMany({
          where: { contestedAt: { not: null }, contestResolvedAt: null },
          select: {
            id: true, reason: true, contestedAt: true, contestResolvedAt: true, requestedById: true, decidedById: true,
            requestedBy: { select: { name: true } },
            ticket: { select: { ticketNumber: true, ...people.select } },
            verdicts: { where: { source: 'REVIEWER' }, orderBy: { createdAt: 'desc' }, take: 1, select: { byId: true } },
          },
          orderBy: { contestedAt: 'asc' },
        })
      : [],
  ])

  const now = new Date()
  const { escOverdueHours, escDayStartHour, escDayEndHour } = settings
  const pendingRows: PendingRow[] = sortQueue(pending).map(r => ({
    id: r.id,
    ticketNumber: r.ticket.ticketNumber,
    urgent: r.urgent,
    requesterName: r.requestedBy.name,
    reasonLabel: escalationReasonLabel(r.reason),
    evidenceScore: r.evidenceScore,
    routeLabel: ROUTE_LABEL[r.suggestedRoute],
    waiting: formatBusinessHours(businessHoursBetween(r.createdAt, now, escDayStartHour, escDayEndHour)),
    overdue: isOverdue(r.createdAt, now, escOverdueHours, escDayStartHour, escDayEndHour),
    canDecide: canDecide(reviewer.id, r.requestedById, ticketPeople(r.ticket)),
  }))
  const verdictRows: VerdictRow[] = needsVerdict.map(r => ({
    id: r.id,
    ticketNumber: r.ticket.ticketNumber,
    requesterName: r.requestedBy.name,
    reasonLabel: escalationReasonLabel(r.reason),
    approvedOn: formatWeekdayDayMonth(r.decidedAt ?? r.createdAt),
    why: r.sampled ? 'Spot check' : 'Closed at L1 after L2',
    canDecide: adminVerdictError({ id: reviewer.id, role: 'ADMIN' }, r.requestedById, ticketPeople(r.ticket)) === null,
  }))

  const contestRows: ContestRow[] = contests.map(r => ({
    id: r.id,
    ticketNumber: r.ticket.ticketNumber,
    requesterName: r.requestedBy.name,
    reasonLabel: escalationReasonLabel(r.reason),
    contestedOn: formatWeekdayDayMonth(r.contestedAt!),
    canDecide: settleError(
      { ...r, reviewedById: r.verdicts[0]?.byId ?? null }, { id: reviewer.id, role: 'ADMIN' }, ticketPeople(r.ticket),
    ) === null,
  }))

  return (
    <div className="tf-page">
      <PageHeader
        title="Review L2 requests"
        description="Urgent requests first, then the oldest. Decide whether each one needs L2."
      />
      <Card title="Waiting for a decision" titleAs="h2">
        <PendingTable rows={pendingRows} />
      </Card>
      {reviewer.isAdmin && (
        <Card title="Needs a verdict" titleAs="h2">
          <div className="flex flex-col gap-3">
            <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>
              Approved requests nobody reviewed: say whether each escalation was justified.
            </p>
            <VerdictTable rows={verdictRows} />
          </div>
        </Card>
      )}
      {reviewer.isAdmin && (
        <Card title="Open contests" titleAs="h2">
          <div className="flex flex-col gap-3">
            <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>
              Engineers who disagree with a decision: read why, then settle it with a verdict.
            </p>
            <ContestTable rows={contestRows} />
          </div>
        </Card>
      )}
    </div>
  )
}
