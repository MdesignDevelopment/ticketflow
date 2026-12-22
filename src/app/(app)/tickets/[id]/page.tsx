import { Fragment, type ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Alert, Badge, Card, Link, StatusPill } from '@mdesign-solutions/ui'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import LinkButton from '@/components/ui/LinkButton'
import { urgencyLabel } from '@/components/ui/TicketPills'
import { escalationReasonLabel, isEscalationReason } from '@/lib/escalation-reasons'
import { canSeeRequestPanel, canWithdrawRequest, sharesTopic } from '@/lib/escalation/request'
import { contestableRequest } from '@/lib/escalation/decision'
import { evidenceLines } from '@/lib/escalation/review-view'
import { reviewerOf } from '@/lib/escalation/reviewers.server'
import { splitTopics } from '@/lib/ticket-topics'
import { reopenUntilIso } from '@/lib/reopen-window'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { jiraUrl } from '@/lib/jira-link'
import { OPEN_STATUSES } from '@/lib/dashboard-rules'
import { canJoin, canManageCoEngineers, canWithdraw, isSolvedStatus, namesText } from '@/lib/co-engineers'
import { withAway } from '@/lib/availability.server'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { escalationSince, getOpenL2Ages } from '@/app/(app)/admin/internal-dashboard/l2/getL2Data'
import TicketAttachments from './TicketAttachments'
import { TicketEditProvider, TicketHeaderActions, AssignEngineerButton, JoinTicketButton, WithdrawHelpButton, type AssignData } from './TicketActions'
import { CopyValue, TicketBreadcrumbs } from './TicketBits'
import MarkNotificationsRead from './MarkNotificationsRead'
import { DayStrip, L2Scale, StripFooter } from './DayStrip'
import EscalationRequestPanel, { type EscalationPanelData } from './EscalationRequestPanel'
import type { RequestL2Data } from './EscalationRequestDialog'
import { requestPill } from './escalation-view'
import { dayText, ticketSituation, type Pill, type Situation } from './situation'

/** CATEGORY_1 → "Category 1", MARLIN_ISSUE → "Marlin issue". */
const humanize = (v: string | null | undefined) =>
  v ? v.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase()) : null

const SELF_SERVICE: Record<string, string> = {
  YES: 'Partner can solve it alone',
  PARTIALLY: 'Partner can partly solve it',
  NO: "Partner can't solve it alone",
  UNKNOWN: 'Not known',
}

const LIBRARY: Record<string, string> = {
  ALREADY_EXISTS: 'A page exists',
  CREATED: 'Page written',
  WILL_CREATE: 'Page to write',
  NOT_NEEDED: 'No page needed',
  UNKNOWN: 'Not known',
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const muted = { color: 'var(--ink-muted)' }

function SituationPill({ pill }: { pill: Pill }) {
  return <StatusPill tone={pill.tone} icon={pill.icon}>{pill.label}</StatusPill>
}

function Priority({ urgency }: { urgency: string }) {
  if (urgency === 'NOT_SPECIFIED') return null
  const label = `${urgencyLabel(urgency)} priority`
  return urgency === 'HIGH'
    ? <StatusPill tone="danger" icon="arrow-up">{label}</StatusPill>
    : <Badge variant="outline">{label}</Badge>
}

/** Label / value rows. */
function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="tf-kv">
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd>{value ?? <span style={muted}>—</span>}</dd>
        </Fragment>
      ))}
    </dl>
  )
}

/** A context card at the bottom of the right column: eyebrow, a headline, one or two sentences, maybe a button. */
function ContextCard({ eyebrow, title, children, action }: { eyebrow: string; title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <Card eyebrow={eyebrow} title={title} titleAs="h2">
      <div className="flex flex-col gap-3 items-start">
        <p className="body-sm" style={{ color: 'var(--ink)', margin: 0 }}>{children}</p>
        {action}
      </div>
    </Card>
  )
}

/** The status card: where the ticket stands, as a day strip or (at L2) a scale. */
function StatusCard({ s }: { s: Situation }) {
  if (s.kind === 'atL2') {
    const { short, long } = s.scale
    return (
      <Card title={s.title} titleAs="h2">
        <div className="flex flex-col gap-4">
          <L2Scale scale={s.scale} />
          <StripFooter
            legend={[
              { kind: 'teal', label: `Recent, under ${short}` },
              { kind: 'empty', label: 'In between' },
              { kind: 'flag', label: `Old, over ${long}` },
            ]}
            caption={s.caption}
          />
        </div>
      </Card>
    )
  }
  if (!s.strip) {
    return (
      <Card title={s.title} titleAs="h2">
        <p className="body-ui" style={{ ...muted, margin: 0 }}>No solved date was recorded, so the outcome can&apos;t be drawn.</p>
      </Card>
    )
  }
  return (
    <Card title={s.title} titleAs="h2">
      <div className="flex flex-col gap-4">
        <DayStrip cells={s.strip.cells} legend={s.strip.legend} label={s.title} />
        <StripFooter legend={s.strip.legend} caption={s.strip.caption} />
      </div>
    </Card>
  )
}

export default async function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  const viewer = (session?.user ?? {}) as { id?: string; role?: string }
  const userRole = viewer.role
  const canEdit = userRole === 'ADMIN' || userRole === 'ENGINEER'
  const isAdmin = userRole === 'ADMIN'
  const now = new Date()

  const settings = await getDashboardSettings()
  const [ticket, documentations, activeUsers, popZones, issueTopics, solutionTopics, partners, requests] = await Promise.all([
    prisma.ticket.findUnique({
      where: { id },
      include: {
        engineer: { select: { id: true, name: true } },
        coEngineers: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
        solvedBy: { select: { id: true, name: true } },
        documentations: { select: { id: true, title: true, url: true, description: true } },
        attachments: true,
        history: {
          where: { field: 'status' },
          orderBy: { createdAt: 'asc' },
          select: { oldValue: true, newValue: true, createdAt: true },
        },
      },
    }),
    canEdit ? prisma.documentation.findMany({ orderBy: [{ section: 'asc' }, { order: 'asc' }], select: { id: true, title: true, section: true } }) : [],
    canEdit ? prisma.user.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, role: true } }) : [],
    canEdit ? prisma.popZone.findMany({ orderBy: { name: 'asc' }, select: { name: true } }) : [],
    canEdit ? prisma.issueTopic.findMany({ orderBy: { name: 'asc' }, select: { name: true } }) : [],
    canEdit ? prisma.solutionTopic.findMany({ orderBy: { name: 'asc' }, select: { name: true } }) : [],
    canEdit ? prisma.partner.findMany({ orderBy: { name: 'asc' }, select: { name: true } }) : [],
    // The ticket's L2 requests, newest first, as the engineer sees them: no score, route or verdict is loaded.
    canEdit ? prisma.escalationRequest.findMany({
      where: { ticketId: id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, state: true, reason: true, evidence: true, createdAt: true, requestedById: true, autoWithdrawn: true,
        decidedById: true, decidedAt: true, decisionNote: true, contestedAt: true, contestResolvedAt: true,
        requestedBy: { select: { name: true } },
        decidedBy: { select: { name: true } },
        assignedTo: { select: { name: true } },
        solution: { select: { id: true, title: true } },
        // When and by whom the request was reviewed, and the note: never the verdict itself.
        verdicts: {
          where: { source: 'REVIEWER' }, orderBy: { createdAt: 'desc' }, take: 1,
          select: { createdAt: true, note: true, by: { select: { name: true } } },
        },
      },
    }) : [],
  ])
  if (!ticket) notFound()
  const latestRequest = requests[0] ?? null
  const unreadNotifications = viewer.id
    ? (await prisma.notification.findMany({ where: { userId: viewer.id, ticketId: ticket.id, readAt: null }, select: { id: true } })).map(n => n.id)
    : []

  const receivedAt = ticket.receivedAt ?? ticket.createdAt
  const partner = ticket.subcontractor || ticket.designPartner
  const statusRows = ticket.history
  const isAtL2 = ticket.status === 'ESCALATED_TO_L2'

  // Only what this situation shows is loaded.
  const historyStart = isAtL2 ? (await prisma.ticketHistory.aggregate({ _min: { createdAt: true } }))._min.createdAt : null
  const escalatedAt = isAtL2
    ? escalationSince({ ...ticket, receivedAt }, statusRows.map(r => ({ ...r, ticketId: ticket.id })), historyStart, now)
    : undefined

  const s = ticketSituation({
    status: ticket.status,
    onHoldReason: ticket.onHoldReason,
    receivedAt,
    onHoldAt: ticket.onHoldAt,
    lastReminderAt: ticket.lastReminderAt,
    updatedAt: ticket.updatedAt,
    solvedAt: ticket.solvedAt,
    actualEnd: ticket.actualEnd,
    firstReplyAt: ticket.firstReplyAt,
    partner,
    statusRows,
    escalatedAt,
    now,
    settings: {
      promiseDays: settings.firstReplyPromiseDays,
      reminderAfterDays: settings.reminderAfterDays,
      reopenWindowDays: settings.reopenWindowDays,
      l2ReturnedUnansweredDays: settings.l2ReturnedUnansweredDays,
      l2AgeEdgeShort: settings.l2AgeEdgeShort,
      l2AgeEdgeLong: settings.l2AgeEdgeLong,
    },
  })

  const [load, l2] = await Promise.all([
    s.kind === 'new' && canEdit ? engineerLoad(ticket.engineerId) : null,
    s.kind === 'atL2' ? l2Now(now, historyStart, settings.l2AgeEdgeLong) : null,
  ])

  const jira = jiraUrl(ticket.description)
  const solutions = ticket.solutionTopic ? ticket.solutionTopic.split(', ').filter(Boolean) : []
  const solutionText = solutions.join(', ') || null
  const wentToL2 = statusRows.some(r => r.newValue === 'ESCALATED_TO_L2')
  const escalation =
    isAtL2 ? (ticket.escalationReason ? `escalated (${escalationReasonLabel(ticket.escalationReason).toLowerCase()})` : 'escalated')
    : ticket.status === 'DONE_BY_L2' ? 'solved by L2'
    : wentToL2 ? 'escalated, now back'
    : 'not escalated'
  const ticketFlags = [
    ticket.isValidTicket ? 'Valid' : 'Not valid',
    escalation,
    ticket.isOutlier ? 'outlier' : 'not an outlier',
    ...(ticket.reopenCount > 0 ? [ticket.reopenCount === 1 ? 'reopened once' : `reopened ${ticket.reopenCount} times`] : []),
  ].join(' · ')

  // Closed is read-only for files too, admins included (they correct fields from the ⋯ menu).
  const attachmentsMode = s.kind === 'closed' ? 'readonly' : s.kind === 'solved' ? 'compact' : 'edit'
  const isOpenWork = s.kind === 'new' || s.kind === 'inProgress' || s.kind === 'reopened'
  const showDocumented = isOpenWork && !ticket.firstReplyAt && ticket.documentations.length > 0
  // In "Back from L2" the L2 answer card names the solution; the solution card would repeat it.
  const showSolutionCard = !(s.kind === 'backFromL2' && solutionText && ticket.documentations.length === 0)

  // Owner and co-engineers: admins and the owner manage them; others join a ticket that asks for help.
  const canManage = canEdit && canManageCoEngineers(viewer, ticket)
  const coEngineerIds = ticket.coEngineers.map(c => c.id)
  const helpOpen = !!ticket.helpRequestedAt && isOpenWorkOrWaiting(s.kind)
  // Admins answer a request from Edit (add someone) rather than by joining themselves.
  const joinable = helpOpen && !isAdmin && canJoin(viewer, { ...ticket, coEngineerIds })
  // A co-engineer can withdraw from an open ticket (the ⋯ menu).
  const mayWithdraw = canEdit && canWithdraw(viewer, { status: ticket.status, coEngineerIds })
  // Credit goes to whoever marked it solved; worth a row only when that isn't the owner.
  const solvedByOther = isSolvedStatus(ticket.status) && ticket.solvedBy && ticket.solvedBy.id !== ticket.engineerId ? ticket.solvedBy.name : null

  // Who is away today (leave, project): shown in the pickers and not assignable.
  const engineers = await withAway(activeUsers, viewer.id)

  // "Assign an engineer" (open tickets): active engineers not on it yet, with the open tickets they own.
  const assignable = canManage && isOpenWorkOrWaiting(s.kind)
  const openByOwner = assignable
    ? new Map((await prisma.ticket.groupBy({
        by: ['engineerId'],
        where: { isValidTicket: true, archivedAt: null, status: { in: OPEN_STATUSES.filter(st => st !== 'ESCALATED_TO_L2') } },
        _count: { _all: true },
      })).map(g => [g.engineerId, g._count._all]))
    : null
  const assign: AssignData | null = openByOwner
    ? {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        owner: ticket.engineer.name,
        coEngineerIds,
        candidates: engineers
          .filter(e => e.role === 'ENGINEER' && e.id !== ticket.engineerId && !coEngineerIds.includes(e.id))
          .map(e => ({ id: e.id, name: e.name, open: openByOwner.get(e.id) ?? 0, away: e.away })),
      }
    : null

  const edit = canEdit
    ? {
        ticket,
        documentations,
        engineers: engineers.map(({ id, name, away }) => ({ id, name, away })),
        canManageCoEngineers: canManage,
        coEngineerOptions: engineers.filter(e => e.role === 'ADMIN' || e.role === 'ENGINEER').map(({ id, name, away }) => ({ id, name, away })),
        popZones: popZones.map(p => p.name),
        issueTopics: issueTopics.map(t => t.name),
        solutionTopics: solutionTopics.map(t => t.name),
        partners: partners.map(p => p.name),
        reopenUntil: reopenUntilIso(ticket, now, settings.reopenWindowDays),
      }
    : null

  // Request L2: the owner or a co-engineer, on an open ticket that is not at L2 and has no request waiting.
  const worksOnIt = !!viewer.id && (viewer.id === ticket.engineerId || coEngineerIds.includes(viewer.id))
  const requestPending = latestRequest?.state === 'PENDING'
  const mayRequestL2 = canEdit && worksOnIt && !ticket.archivedAt && !isSolvedStatus(ticket.status) && !isAtL2 && !requestPending
  const requestL2: RequestL2Data | null = mayRequestL2
    ? {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        sentBack: latestRequest?.state === 'SENT_BACK',
        solution: await topicSolution(ticket.id, ticket.issueTopic),
        askJira: isAdmin && !jira,
      }
    : null
  // The request card: the requester, the owner, co-engineers, admins and reviewers. Others only see the pending pill.
  const people = { engineerId: ticket.engineerId, coEngineerIds }
  const seesPanel = !!latestRequest && (canSeeRequestPanel(viewer, false, latestRequest.requestedById, people)
    || canSeeRequestPanel(viewer, !!(await reviewerOf(viewer.id)), latestRequest.requestedById, people))
  // The requester contests their most recent reviewed decision, even under a newer request.
  const contestable = contestableRequest(
    requests.map(r => ({ ...r, reviewedAt: r.verdicts[0]?.createdAt ?? null })), viewer.id, now, settings.escContestDays,
  )
  const reviewed = latestRequest?.verdicts[0] ?? null
  const pillOf = (r: NonNullable<typeof latestRequest>) =>
    requestPill({ ...r, assigneeName: r.assignedTo?.name ?? null, deciderName: r.decidedBy?.name ?? null })
  const escalationPanel: EscalationPanelData | null = latestRequest && seesPanel
    ? {
        requestId: latestRequest.id,
        ticketId: ticket.id,
        state: latestRequest.state,
        autoWithdrawn: latestRequest.autoWithdrawn,
        reasonLabel: escalationReasonLabel(latestRequest.reason),
        requesterName: latestRequest.requestedBy.name,
        requestedOn: formatWeekdayDayMonth(latestRequest.createdAt),
        // A reviewer's decision, or else an admin's verdict on a request nobody decided: who wrote the note, and when.
        deciderName: latestRequest.decidedBy?.name ?? reviewed?.by?.name ?? null,
        assigneeName: latestRequest.assignedTo?.name ?? null,
        decidedOn: latestRequest.decidedById && latestRequest.decidedAt ? formatWeekdayDayMonth(latestRequest.decidedAt)
          : reviewed ? formatWeekdayDayMonth(reviewed.createdAt) : null,
        decisionNote: latestRequest.decidedById ? latestRequest.decisionNote : reviewed?.note ?? null,
        solution: latestRequest.solution,
        // What the engineer gave as evidence, for L2 once the request is approved.
        evidence: latestRequest.state === 'APPROVED' && isEscalationReason(latestRequest.reason)
          ? evidenceLines(latestRequest.evidence, latestRequest.reason) : [],
        contestedOn: latestRequest.contestedAt ? formatWeekdayDayMonth(latestRequest.contestedAt) : null,
        contestResolvedOn: latestRequest.contestResolvedAt ? formatWeekdayDayMonth(latestRequest.contestResolvedAt) : null,
        canWithdraw: requestPending && canWithdrawRequest(viewer, latestRequest, ticket),
        // The requester contests a reviewed decision once, within the contest window.
        canContest: contestable?.id === latestRequest.id,
        earlierContest: contestable && contestable.id !== latestRequest.id
          ? { requestId: contestable.id, line: `Your earlier request of ${formatWeekdayDayMonth(contestable.createdAt)} · ${pillOf(contestable).label}` }
          : null,
      }
    : null

  const missingReason = isAtL2 && !ticket.escalationReason
  const missingJira = isAtL2 && !jira

  return (
    <TicketEditProvider edit={edit} assign={assign}>
      {unreadNotifications.length > 0 && <MarkNotificationsRead ids={unreadNotifications} />}
      <div className="tf-page w-full">
        <header className="flex flex-col gap-3">
          <TicketBreadcrumbs ticketNumber={ticket.ticketNumber} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono body-ui" style={muted}>{ticket.ticketNumber}</span>
            <SituationPill pill={s.pill} />
            {s.subPill && <SituationPill pill={s.subPill} />}
            {requestPending && <SituationPill pill={requestPill({ state: 'PENDING', autoWithdrawn: false, assigneeName: null, deciderName: null })} />}
            <Priority urgency={ticket.urgency} />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="tf-ticket__title">{ticket.issueTopic || `Ticket ${ticket.ticketNumber}`}</h1>
            <TicketHeaderActions
              ticketId={ticket.id}
              ticketNumber={ticket.ticketNumber}
              kind={s.kind}
              canEdit={canEdit}
              isAdmin={isAdmin}
              confirmed={!!ticket.firstReplyAt}
              partner={partner}
              solution={solutionText}
              jiraUrl={jira}
              canAskForHelp={canManage}
              canWithdraw={mayWithdraw}
              owner={ticket.engineer.name}
              helpRequested={!!ticket.helpRequestedAt}
              requestL2={requestL2}
              followUp={{
                designPartner: ticket.designPartner,
                subcontractor: ticket.subcontractor,
                popZone: ticket.popZone ? ticket.popZone.split(', ').filter(Boolean) : [],
                issueTopic: ticket.issueTopic ? ticket.issueTopic.split(', ').filter(Boolean) : [],
                category: ticket.category,
                issueType: ticket.issueType,
                description: `Follow-up of ${ticket.ticketNumber}.\n\n`,
              }}
            />
          </div>
        </header>

        <div className="tf-ticket">
          <div className="tf-ticket__col">
            {escalationPanel && <EscalationRequestPanel data={escalationPanel} />}
            {s.kind === 'closed' && (
              <Alert tone="neutral" title={s.closedDay ? `Closed on ${dayText(s.closedDay)}. This ticket is read-only.` : 'This ticket is closed and read-only.'}>
                {canEdit ? 'Something came back? Open a follow-up ticket: it starts with this ticket’s partner, place and topic.' : null}
              </Alert>
            )}
            {s.kind === 'backFromL2' && s.flagged && (
              <Alert tone="danger" title={`L2 answered on ${dayText(s.returnedDay)}. Nobody has replied since.`}>
                {`The fix is ready on our side. ${partner} is still waiting to hear it.`}
              </Alert>
            )}
            {helpOpen && canEdit && (
              <Alert
                tone="info"
                title={`${ticket.engineer.name} asked for help on ${formatWeekdayDayMonth(ticket.helpRequestedAt!)}`}
                action={
                  joinable ? <JoinTicketButton ticketId={ticket.id} ticketNumber={ticket.ticketNumber} />
                  : canManage ? <WithdrawHelpButton ticketId={ticket.id} />
                  : undefined
                }
              >
                {joinable
                  ? `Join to work on the fix as a co-engineer. ${ticket.engineer.name} stays the owner.`
                  : canManage
                    ? 'Other engineers see this request and can join as co-engineers. It closes when someone joins.'
                    : `Engineers can join as co-engineers; ${ticket.engineer.name} stays the owner.`}
              </Alert>
            )}
            {(missingReason || missingJira) && (
              <Alert
                tone="warning"
                title={missingReason && missingJira ? 'No escalation reason and no Jira link' : missingReason ? 'No escalation reason' : 'No Jira link'}
              >
                {`L2 can't prioritise what it can't see. Add ${missingReason && missingJira ? 'both' : 'it'} so this ticket shows up in the escalation reports.`}
              </Alert>
            )}

            <StatusCard s={s} />

            {ticket.description && (
              <Card
                title="Description"
                titleAs="h2"
                // At L2 the header's "Ask L2 for an update" already opens Jira.
                actions={jira && !(isAtL2 && canEdit) ? <Link href={jira} external>Open in Jira</Link> : undefined}
              >
                <p className="body-ui" style={{ color: 'var(--ink)', margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {ticket.description}
                </p>
              </Card>
            )}

            {showSolutionCard && (
              <Card title="Solution" titleAs="h2">
                <div className="flex flex-col gap-3">
                  {solutions.length > 0 ? (
                    <span className="flex flex-wrap gap-1">
                      {solutions.map(t => <Badge key={t} variant="teal">{t}</Badge>)}
                    </span>
                  ) : (
                    <p className="body-ui" style={{ ...muted, margin: 0 }}>Not set yet.</p>
                  )}
                  {ticket.documentations.length > 0 && !showDocumented && (
                    <ul className="flex flex-col gap-1" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                      {ticket.documentations.map(doc => (
                        <li key={doc.id} className="body-sm">
                          <Link href={doc.url} external>{doc.title}</Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>
            )}

            {showDocumented && (
              <Alert
                tone="info"
                title="The answer is already documented"
                action={ticket.documentations.map(doc => <Link key={doc.id} href={doc.url} external>{doc.title}</Link>)}
              >
                {`${ticket.canUserSolve === 'NO' ? "The partner can't solve this alone, but the Library has a page for this topic." : 'The Library has a page for this topic.'} Send it with your confirmation, so the next one may not become a ticket.`}
              </Alert>
            )}

            <TicketAttachments
              ticketId={ticket.id}
              mode={attachmentsMode}
              initialAttachments={ticket.attachments.map(a => ({ ...a, createdAt: a.createdAt.toISOString() }))}
            />
          </div>

          <aside className="tf-ticket__col" aria-label="Ticket details">
            <Card title="Who and where" titleAs="h2" actions={<AssignEngineerButton variant="ghost" />}>
              <Facts
                rows={[
                  ['Owner', ticket.engineer.name],
                  ['Co-engineers', coEngineerIds.length ? namesText(ticket.coEngineers.map(c => c.name)) : null],
                  ...(solvedByOther ? [['Solved by', solvedByOther] as [string, ReactNode]] : []),
                  ['Subcontractor', ticket.subcontractor || null],
                  ['Design partner', ticket.designPartner || null],
                  ['POP zone', ticket.popZone ? (
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-mono" style={{ overflowWrap: 'anywhere' }}>
                        {/* Break long codes after an underscore rather than mid-word. */}
                        {ticket.popZone.split('_').map((part, i, all) => (
                          <Fragment key={i}>{part}{i < all.length - 1 && <>_<wbr /></>}</Fragment>
                        ))}
                      </span>
                      <CopyValue value={ticket.popZone} label="Copy POP zone" />
                    </span>
                  ) : null],
                ]}
              />
            </Card>

            <Card title="Classification" titleAs="h2">
              <Facts
                rows={[
                  ['Category', humanize(ticket.category)],
                  ['Issue type', humanize(ticket.issueType)],
                  ['Self-service', SELF_SERVICE[ticket.canUserSolve] ?? humanize(ticket.canUserSolve)],
                  ['Library', LIBRARY[ticket.documentationStatus] ?? humanize(ticket.documentationStatus)],
                  ['Ticket', ticketFlags],
                ]}
              />
            </Card>

            {load && (
              <ContextCard eyebrow="Before you act" title="Engineer load" action={<AssignEngineerButton />}>
                {ticket.engineer.name} holds <strong>{load.open}</strong> open tickets{load.most ? ', the most in the team' : ''}.
                {load.least ? ` ${load.least.name} holds ${load.least.open}.` : ''}
              </ContextCard>
            )}

            {l2 && (
              <ContextCard
                eyebrow="L2 right now"
                title={`${l2.open} open escalation${l2.open === 1 ? '' : 's'}`}
                action={<LinkButton href="/tickets?status=ESCALATED_TO_L2" variant="secondary" size="sm" iconStart="chart-column">See open escalations</LinkButton>}
              >
                {[
                  l2.perMonth != null ? `L2 sent back about ${l2.perMonth} a month since ${l2.since}` : null,
                  `${l2.old} open escalation${l2.old === 1 ? ' is' : 's are'} older than ${settings.l2AgeEdgeLong === 20 ? 'a month' : `${settings.l2AgeEdgeLong} business days`}`,
                ].filter(Boolean).join(', and ') + '.'}
              </ContextCard>
            )}

            {s.kind === 'backFromL2' && (
              <ContextCard eyebrow="L2's answer" title={solutionText ?? 'No solution recorded'}>
                {solutionText
                  ? `Tell ${partner} what changed and ask them to check.`
                  : `L2 left no solution topic. Ask L2 what they changed, then tell ${partner}.`}
              </ContextCard>
            )}
          </aside>
        </div>
      </div>
    </TicketEditProvider>
  )
}

/** A Solution linked to another ticket that shares a topic with this one (as the evidence score looks for it). */
async function topicSolution(ticketId: string, issueTopic: string | null): Promise<{ id: string; title: string } | null> {
  const topics = splitTopics(issueTopic)
  if (topics.length === 0) return null
  const rows = await prisma.ticket.findMany({
    where: { id: { not: ticketId }, solutionId: { not: null }, OR: topics.map(t => ({ issueTopic: { contains: t } })) },
    select: { issueTopic: true, solution: { select: { id: true, title: true } } },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  })
  return rows.find(r => r.solution && sharesTopic(topics, r.issueTopic))?.solution ?? null
}

/** Situations where the ticket is still being worked or waited on, so a help request still applies. */
function isOpenWorkOrWaiting(kind: Situation['kind']) {
  return kind !== 'solved' && kind !== 'closed'
}

/**
 * Open tickets of the ticket's engineer against the team (active engineers, valid, not archived), shown only when the
 * engineer is on high load: more than 1.5 × the team average, the Daily operations rule.
 */
async function engineerLoad(engineerId: string) {
  const [users, counts] = await Promise.all([
    prisma.user.findMany({ where: { role: 'ENGINEER', active: true }, select: { id: true, name: true } }),
    prisma.ticket.groupBy({
      by: ['engineerId'],
      where: { isValidTicket: true, archivedAt: null, status: { in: [...OPEN_STATUSES] } },
      _count: { _all: true },
    }),
  ])
  const byId = new Map(counts.map(c => [c.engineerId, c._count._all]))
  const rows = users.map(u => ({ ...u, open: byId.get(u.id) ?? 0 }))
  const me = rows.find(r => r.id === engineerId)
  if (!me || rows.length < 2) return null
  const avg = rows.reduce((n, r) => n + r.open, 0) / rows.length
  if (me.open <= Math.round(avg * 1.5 * 10) / 10) return null
  const others = rows.filter(r => r.id !== engineerId).sort((a, b) => a.open - b.open || a.name.localeCompare(b.name))
  return { open: me.open, most: others.every(o => o.open < me.open), least: others[0] ?? null }
}

/** The L2 queue now: open escalations, how many are old, and how many L2 sends back a month since the history began. */
async function l2Now(now: Date, historyStart: Date | null, longEdge: number) {
  const [ages, returned] = await Promise.all([
    getOpenL2Ages(now),
    historyStart
      ? prisma.ticketHistory.count({ where: { field: 'status', oldValue: 'ESCALATED_TO_L2', ticket: { isValidTicket: true } } })
      : 0,
  ])
  const months = historyStart ? (now.getTime() - historyStart.getTime()) / (30.44 * 86_400_000) : 0
  return {
    open: ages.length,
    old: ages.filter(a => a > longEdge).length,
    perMonth: months >= 1 ? Math.round(returned / months) : null,
    since: historyStart ? MONTHS[Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', month: 'numeric' }).format(historyStart)) - 1] : '',
  }
}
