import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { isSolvedStatus } from '@/lib/co-engineers'
import { jiraUrl } from '@/lib/jira-link'
import { notifyEscalation } from '@/lib/notifications.server'
import { ENGINE_VERSION, evidenceErrors, evidenceScore } from '@/lib/escalation/evidence'
import { isLate, routeFor } from '@/lib/escalation/routing'
import {
  OVERRIDE_MIN_LENGTH,
  SELF_APPROVE_JIRA_ERROR,
  canWithdrawRequest,
  chooseRoute,
  escalationSettingsSnap,
  needsWhatChanged,
  parseRequestBody,
  selfApproves,
} from '@/lib/escalation/request'
import { approvalJira } from '@/lib/escalation/decision'
import { loadCredibility, loadEvidenceFacts } from '@/lib/escalation/facts.server'
import { eligibleReviewerIds } from '@/lib/escalation/reviewers.server'
import { EscalationConflict, approveRequest, withdrawRequest } from '@/lib/escalation/actions.server'

type Params = { params: Promise<{ id: string }> }

const PENDING_EXISTS = 'A request is already waiting for review.'

class PendingExists extends Error {}

/** The owner or a co-engineer asks for L2. The engine scores the request and routes it; see src/lib/escalation. */
export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string; role?: string }
  if (!user.id || (user.role !== 'ENGINEER' && user.role !== 'ADMIN')) {
    return NextResponse.json({ error: 'Only engineers can request L2.' }, { status: 403 })
  }

  const parsed = parseRequestBody(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const { reason, evidence, whatChanged, override, jiraLink } = parsed

  const { id } = await params
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: {
      engineerId: true, status: true, archivedAt: true, description: true, urgency: true,
      coEngineers: { select: { id: true } },
    },
  })
  if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const coEngineerIds = ticket.coEngineers.map(c => c.id)
  if (user.id !== ticket.engineerId && !coEngineerIds.includes(user.id)) {
    return NextResponse.json({ error: 'Only the owner or a co-engineer can request L2.' }, { status: 403 })
  }
  if (ticket.archivedAt || isSolvedStatus(ticket.status) || ticket.status === 'ESCALATED_TO_L2') {
    const error = ticket.archivedAt ? 'This ticket is archived.'
      : ticket.status === 'ESCALATED_TO_L2' ? 'This ticket is already at L2.'
      : 'This ticket is solved.'
    return NextResponse.json({ error }, { status: 409 })
  }

  const latest = await prisma.escalationRequest.findFirst({
    where: { ticketId: id },
    orderBy: { createdAt: 'desc' },
    select: { state: true },
  })
  if (latest?.state === 'PENDING') return NextResponse.json({ error: PENDING_EXISTS }, { status: 409 })
  const errors = evidenceErrors(reason, evidence)
  if (Object.keys(errors).length > 0) return NextResponse.json({ errors }, { status: 400 })
  if (needsWhatChanged(latest?.state ?? null, whatChanged)) {
    return NextResponse.json({ error: 'Say what changed since it was sent back.' }, { status: 400 })
  }

  const now = new Date()
  const settings = await getDashboardSettings()
  const [facts, credibility] = await Promise.all([
    loadEvidenceFacts(id, reason, evidence, settings, now),
    loadCredibility(user.id, now),
  ])
  const { score, parts } = evidenceScore(facts)
  const urgent = ticket.urgency === 'HIGH'
  const suggestedRoute = routeFor(score, credibility.band, urgent)
  // The fast lane approves with no reviewer, so only when the description already has the Jira link.
  const choice = chooseRoute(settings.escEnforceRouting === 1, suggestedRoute, override, !!jiraUrl(ticket.description))
  if (choice.kind === 'rework') {
    return NextResponse.json({ rework: true, parts, solutionHint: facts.solutionHint }, { status: 422 })
  }
  if (choice.kind === 'shortOverride') {
    return NextResponse.json({ error: `Explain why it still needs L2 in at least ${OVERRIDE_MIN_LENGTH} characters.` }, { status: 400 })
  }
  const { route, overrideNote } = choice

  const reviewers = route === 'REVIEW' ? await eligibleReviewerIds({ engineerId: ticket.engineerId, coEngineerIds }, user.id) : []
  const selfApproved = selfApproves(route, reviewers.length, user.role)
  // An admin's self-approval sends the ticket to L2 straight away, so it needs the Jira link (sent or in the description).
  const selfJira = selfApproved ? approvalJira(jiraLink, ticket.description) : null
  if (selfApproved && !selfJira) return NextResponse.json({ error: SELF_APPROVE_JIRA_ERROR }, { status: 400 })
  const sampled = route === 'FAST_LANE' && Math.random() < settings.escSampleRatePercent / 100
  const requesterId = user.id

  let created: { id: string; state: string; route: string }
  try {
    created = await prisma.$transaction(async tx => {
      const pending = await tx.escalationRequest.count({ where: { ticketId: id, state: 'PENDING' } })
      if (pending > 0) throw new PendingExists()
      const request = await tx.escalationRequest.create({
        data: {
          ticketId: id,
          requestedById: requesterId,
          createdAt: now,
          reason,
          evidence: evidence as Prisma.InputJsonValue,
          evidenceScore: score,
          evidenceParts: parts,
          suggestedRoute,
          route,
          engineVersion: ENGINE_VERSION,
          settingsSnap: escalationSettingsSnap(settings),
          urgent,
          late: isLate(facts.l1Since, now, settings.escLateDays),
          selfApproved,
          sampled,
          overrideNote,
          whatChanged,
        },
        select: { id: true, ticketId: true, reason: true },
      })
      if (route === 'FAST_LANE' || selfApproved) {
        await approveRequest(tx, request, requesterId, selfJira?.addToDescription ? selfJira.link : null)
        return { id: request.id, state: 'APPROVED', route }
      }
      return { id: request.id, state: 'PENDING', route }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  } catch (err) {
    if (err instanceof PendingExists || (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034')) {
      return NextResponse.json({ error: PENDING_EXISTS }, { status: 409 })
    }
    if (err instanceof EscalationConflict) return NextResponse.json({ error: err.message }, { status: 409 })
    throw err
  }

  if (created.state === 'PENDING') {
    await notifyEscalation('ESCALATION_REQUESTED', id, requesterId, reviewers)
      .catch(err => console.error('Escalation notifications failed', err))
  }
  return NextResponse.json(created, { status: 201 })
}

/** The requester, the owner or an admin withdraws the pending request. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string; role?: string }

  const { id } = await params
  const request = await prisma.escalationRequest.findFirst({
    where: { ticketId: id, state: 'PENDING' },
    select: { id: true, requestedById: true, ticket: { select: { engineerId: true } } },
  })
  if (!request) return NextResponse.json({ error: 'No request is waiting for review.' }, { status: 404 })
  if (!canWithdrawRequest(user, request, request.ticket)) {
    return NextResponse.json({ error: 'Only the requester, the owner or an admin can withdraw this request.' }, { status: 403 })
  }

  const withdrawn = await prisma.$transaction(tx => withdrawRequest(tx, request.id, false))
  if (!withdrawn) return NextResponse.json({ error: 'This request was already decided.' }, { status: 409 })
  return NextResponse.json({ id: request.id, state: 'WITHDRAWN' })
}
