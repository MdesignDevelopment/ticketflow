import type { ReactNode } from 'react'
import { notFound, redirect } from 'next/navigation'
import { Alert, Badge, Card, List, ListItem, StatusPill } from '@mdesign-solutions/ui'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import PageHeader from '@/components/ui/PageHeader'
import AppLink from '@/components/ui/AppLink'
import LinkButton from '@/components/ui/LinkButton'
import { TicketStatusPill, UrgencyPill } from '@/components/ui/TicketPills'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { businessHoursBetween } from '@/lib/business-hours'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { OPEN_STATUSES } from '@/lib/dashboard-rules'
import { escalationReasonLabel, isEscalationReason } from '@/lib/escalation-reasons'
import { adminVerdictError, settleError, verdictError } from '@/lib/escalation/decision'
import { l1SinceOf } from '@/lib/escalation/request'
import { jiraUrl } from '@/lib/jira-link'
import { eligibleReviewerIds, reviewerOf } from '@/lib/escalation/reviewers.server'
import { EVIDENCE_PART_LABEL, ROUTE_LABEL, VERDICT_LABEL, evidenceLines, formatBusinessHours } from '@/lib/escalation/review-view'
import type { EvidencePart } from '@/lib/escalation/evidence'
import { requestPill } from '@/app/(app)/tickets/[id]/escalation-view'
import MarkNotificationsRead from '@/app/(app)/tickets/[id]/MarkNotificationsRead'
import DecisionForm from './DecisionForm'
import { withAway } from '@/lib/availability.server'

const muted = { color: 'var(--ink-muted)', margin: 0 }
const text = { color: 'var(--ink)', margin: 0, whiteSpace: 'pre-wrap' as const, overflowWrap: 'anywhere' as const }

function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[max-content_minmax(0,1fr)]" style={{ margin: 0 }}>
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="body-sm" style={muted}>{label}</dt>
          <dd className="body-ui" style={text}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const isPart = (v: unknown): v is EvidencePart => typeof v === 'string' && v in EVIDENCE_PART_LABEL

/** One L2 request, full page: what the reviewer needs to judge it, and the decision form. No credibility here. */
export default async function ReviewRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  const reviewer = await reviewerOf((session?.user as { id?: string } | undefined)?.id)
  if (!reviewer) redirect('/dashboard')

  const request = await prisma.escalationRequest.findUnique({
    where: { id },
    select: {
      id: true, ticketId: true, createdAt: true, reason: true, evidence: true, evidenceScore: true, evidenceParts: true,
      suggestedRoute: true, late: true, state: true, autoWithdrawn: true, requestedById: true, sampled: true,
      needsAdminVerdict: true, decidedAt: true, decisionNote: true, whatChanged: true, overrideNote: true,
      decidedById: true, contestedAt: true, contestNote: true, contestResolvedAt: true,
      requestedBy: { select: { name: true } },
      decidedBy: { select: { name: true } },
      assignedTo: { select: { name: true } },
      solution: { select: { title: true } },
      _count: { select: { verdicts: { where: { source: 'REVIEWER' } } } },
      verdicts: {
        where: { source: 'REVIEWER' }, orderBy: { createdAt: 'desc' }, take: 1,
        select: { verdict: true, note: true, createdAt: true, byId: true, by: { select: { name: true } } },
      },
      ticket: {
        select: {
          id: true, ticketNumber: true, status: true, urgency: true, subcontractor: true, designPartner: true,
          issueTopic: true, assignedAt: true, receivedAt: true, createdAt: true, engineerId: true, description: true,
          engineer: { select: { name: true } },
          coEngineers: { select: { id: true } },
        },
      },
    },
  })
  if (!request) notFound()
  // The requester never opens the decision side of their own request: they follow it on the ticket.
  if (request.requestedById === reviewer.id) redirect(`/tickets/${request.ticketId}`)

  const t = request.ticket
  const people = { engineerId: t.engineerId, coEngineerIds: t.coEngineers.map(c => c.id) }
  const settings = await getDashboardSettings()

  // The verdict a contest disputes: admins only (engineers never see verdict wording).
  const reviewed = request.verdicts[0] ?? null
  let mode: 'decide' | 'verdict' | 'settle' | 'blocked' | 'done' = 'done'
  let blockedReason: string | null = null
  if (request.state === 'PENDING') {
    mode = (await eligibleReviewerIds(people, request.requestedById)).includes(reviewer.id) ? 'decide' : 'blocked'
    if (mode === 'blocked') blockedReason = 'You work on this ticket, so another reviewer decides it.'
  } else if (reviewer.isAdmin && request.contestedAt && !request.contestResolvedAt) {
    const refused = settleError({ ...request, reviewedById: reviewed?.byId ?? null }, { id: reviewer.id, role: 'ADMIN' }, people)
    mode = refused ? 'blocked' : 'settle'
    blockedReason = refused?.error ?? null
  } else if (reviewer.isAdmin && !verdictError({ ...request, hasReviewerVerdict: request._count.verdicts > 0 })) {
    mode = adminVerdictError({ id: reviewer.id, role: 'ADMIN' }, request.requestedById, people) ? 'blocked' : 'verdict'
    if (mode === 'blocked') blockedReason = 'You work on this ticket, so another admin gives the verdict.'
  }
  const contestOpen = reviewer.isAdmin && !!request.contestedAt && !request.contestResolvedAt

  const [history, engineers, openByOwner, solutions, lookedAt, unread] = await Promise.all([
    prisma.escalationRequest.findMany({
      where: { ticketId: t.id, id: { not: request.id } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, createdAt: true, state: true, autoWithdrawn: true, decisionNote: true,
        requestedBy: { select: { name: true } }, decidedBy: { select: { name: true } }, assignedTo: { select: { name: true } },
      },
    }),
    mode === 'decide'
      ? prisma.user.findMany({ where: { active: true, role: 'ENGINEER' }, orderBy: { name: 'asc' }, select: { id: true, name: true } })
      : [],
    // Open tickets per owner, counted as "Assign an engineer" on the ticket page counts them.
    mode === 'decide'
      ? prisma.ticket.groupBy({
          by: ['engineerId'],
          where: { isValidTicket: true, archivedAt: null, status: { in: OPEN_STATUSES.filter(st => st !== 'ESCALATED_TO_L2') } },
          _count: { _all: true },
        })
      : [],
    mode === 'decide' ? prisma.solution.findMany({ orderBy: { title: 'asc' }, select: { id: true, title: true } }) : [],
    (() => {
      const e = request.evidence as { solutionLookedAt?: unknown } | null
      return typeof e?.solutionLookedAt === 'string'
        ? prisma.solution.findUnique({ where: { id: e.solutionLookedAt }, select: { title: true } })
        : null
    })(),
    // Opening the request reads the bell's "requests L2" (or, for a contest, "contests an L2 decision") notification.
    prisma.notification.findMany({
      where: {
        userId: reviewer.id, ticketId: t.id, readAt: null,
        ...(contestOpen ? { type: 'ESCALATION_DECIDED', actorId: request.requestedById } : { type: 'ESCALATION_REQUESTED' }),
      },
      select: { id: true },
    }),
  ])

  const opens = new Map(openByOwner.map(g => [g.engineerId, g._count._all]))
  // Engineers away today (leave, project) are listed but can't be picked.
  const candidates = (await withAway(engineers.filter(e => e.id !== t.engineerId && !people.coEngineerIds.includes(e.id)), reviewer.id))
    .map(e => ({ id: e.id, name: e.name, open: opens.get(e.id) ?? 0, away: e.away }))

  const l1Hours = businessHoursBetween(l1SinceOf(t), request.createdAt, settings.escDayStartHour, settings.escDayEndHour)
  const parts = (Array.isArray(request.evidenceParts) ? request.evidenceParts : []).filter(isPart)
  const lines = isEscalationReason(request.reason) ? evidenceLines(request.evidence, request.reason) : []
  const partner = t.subcontractor || t.designPartner

  const facts: Array<[string, ReactNode]> = [
    ['Status', <TicketStatusPill key="s" status={t.status} />],
    ['Urgency', <UrgencyPill key="u" urgency={t.urgency} />],
    ['Owner', t.engineer.name],
    ['Partner', partner || 'Not set'],
    ['Topic', t.issueTopic || 'Not set'],
    ['L1 time before the request', (
      <span key="l1" className="flex flex-wrap items-center gap-2">
        <span className="font-mono">{formatBusinessHours(l1Hours)}</span>
        <span className="body-sm" style={muted}>business hours</span>
        {request.late && <StatusPill tone="warning">Late</StatusPill>}
      </span>
    )],
  ]
  const evidence: Array<[string, ReactNode]> = [
    ...lines.map((l): [string, ReactNode] => [l.label, l.value]),
    ...(request.whatChanged ? [['What changed since it was sent back', request.whatChanged] as [string, ReactNode]] : []),
    ...(request.overrideNote ? [['Why it still needs L2', request.overrideNote] as [string, ReactNode]] : []),
    ...(lookedAt ? [['Solution checked first', lookedAt.title] as [string, ReactNode]] : []),
  ]

  const pill = requestPill({ ...request, assigneeName: request.assignedTo?.name ?? null, deciderName: request.decidedBy?.name ?? null })

  return (
    <div className="tf-page">
      <MarkNotificationsRead ids={unread.map(n => n.id)} />
      <PageHeader
        back={<AppLink href="/review" variant="standalone">Review L2 requests</AppLink>}
        eyebrow="L2 request"
        title={<span className="font-mono">{t.ticketNumber}</span>}
        description={`${escalationReasonLabel(request.reason)} · requested by ${request.requestedBy.name} on ${formatWeekdayDayMonth(request.createdAt)}`}
        actions={<LinkButton href={`/tickets/${t.id}`} variant="secondary" iconStart="arrow-up-right">Open ticket</LinkButton>}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] items-start">
        <div className="flex flex-col gap-6 min-w-0">
          <Card title="Ticket" titleAs="h2">
            <Facts rows={facts} />
          </Card>

          <Card title="Evidence" titleAs="h2">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <p className="body-ui" style={{ margin: 0 }}>
                  <span style={muted}>Evidence score </span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>{request.evidenceScore}</span>
                  <span style={muted}> / 100</span>
                </p>
                <p className="body-ui flex items-center gap-2" style={{ margin: 0 }}>
                  <span style={muted}>Suggested route</span>
                  <Badge>{ROUTE_LABEL[request.suggestedRoute]}</Badge>
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <p className="label" style={{ margin: 0 }}>What counted</p>
                {parts.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {parts.map(p => <Badge key={p} variant={p === 'otherCap' ? 'outline' : 'teal'}>{EVIDENCE_PART_LABEL[p]}</Badge>)}
                  </div>
                ) : (
                  <p className="body-sm" style={muted}>Nothing counted towards the score.</p>
                )}
              </div>
              {evidence.length > 0 && <Facts rows={evidence} />}
            </div>
          </Card>

          <Card title="Earlier L2 requests on this ticket" titleAs="h2">
            {history.length === 0 ? (
              <p className="body-sm" style={muted}>This is the first L2 request on this ticket.</p>
            ) : (
              <List density="compact" label="Earlier L2 requests on this ticket">
                {history.map(h => {
                  const p = requestPill({ ...h, assigneeName: h.assignedTo?.name ?? null, deciderName: h.decidedBy?.name ?? null })
                  return (
                    <ListItem
                      key={h.id}
                      title={`${formatWeekdayDayMonth(h.createdAt)} · ${h.requestedBy.name}`}
                      description={h.decisionNote ?? undefined}
                      meta={<StatusPill tone={p.tone}>{p.label}</StatusPill>}
                    />
                  )
                })}
              </List>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6 min-w-0">
          {contestOpen && (
            <Card title="Contest" titleAs="h2">
              <div className="flex flex-col gap-4 items-start">
                <div className="flex flex-col gap-1">
                  <p className="label" style={{ margin: 0 }}>
                    {`${request.requestedBy.name} contests · ${formatWeekdayDayMonth(request.contestedAt!)}`}
                  </p>
                  {request.contestNote && <p className="body-ui" style={text}>{request.contestNote}</p>}
                </div>
                {reviewed && (
                  <div className="flex flex-col gap-2 items-start">
                    <p className="label" style={{ margin: 0 }}>
                      {`Verdict from ${reviewed.by?.name ?? 'a reviewer'} · ${formatWeekdayDayMonth(reviewed.createdAt)}`}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
                      <Badge variant="outline">{VERDICT_LABEL[reviewed.verdict]}</Badge>
                    </div>
                    {reviewed.note && <p className="body-ui" style={text}>{reviewed.note}</p>}
                  </div>
                )}
              </div>
            </Card>
          )}
          {mode === 'decide' || mode === 'verdict' || mode === 'settle' ? (
            <DecisionForm
              requestId={request.id}
              ticketNumber={t.ticketNumber}
              mode={mode}
              candidates={candidates}
              solutions={solutions}
              jiraLink={jiraUrl(t.description)}
            />
          ) : mode === 'blocked' ? (
            <Alert tone="info" title="You can't decide this one">{blockedReason}</Alert>
          ) : contestOpen ? null : (
            <Card title="Decision" titleAs="h2">
              <div className="flex flex-col gap-3 items-start">
                <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
                {request.decidedAt && (
                  <p className="body-sm" style={muted}>
                    {`${request.decidedBy?.name ?? 'A reviewer'} · ${formatWeekdayDayMonth(request.decidedAt)}`}
                  </p>
                )}
                {request.decisionNote && <p className="body-ui" style={text}>{request.decisionNote}</p>}
                {request.solution && <p className="body-sm" style={{ margin: 0 }}>{`Solution: ${request.solution.title}`}</p>}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
