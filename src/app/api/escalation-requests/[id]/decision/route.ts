import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { notifyAssignments, notifyEscalation } from '@/lib/notifications.server'
import { assigneeError, parseDecisionBody } from '@/lib/escalation/decision'
import { eligibleReviewerIds } from '@/lib/escalation/reviewers.server'
import { EscalationConflict, decideRequest } from '@/lib/escalation/actions.server'
import { ACTION_STATE } from '@/lib/escalation/routing'

type Params = { params: Promise<{ id: string }> }

/** A reviewer decides a pending request: approve, assign to an engineer, solve it themselves, or send it back. */
export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string; role?: string }
  if (!user.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const actorId = user.id

  const { id } = await params
  const request = await prisma.escalationRequest.findUnique({
    where: { id },
    select: {
      id: true, ticketId: true, reason: true, state: true, requestedById: true,
      ticket: { select: { engineerId: true, coEngineers: { select: { id: true } } } },
    },
  })
  if (!request) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const ticket = { engineerId: request.ticket.engineerId, coEngineerIds: request.ticket.coEngineers.map(c => c.id) }
  if (!(await eligibleReviewerIds(ticket, request.requestedById)).includes(actorId)) {
    return NextResponse.json({ error: 'You cannot decide this request.' }, { status: 403 })
  }
  if (request.state !== 'PENDING') return NextResponse.json({ error: 'This request was already decided.' }, { status: 409 })

  const parsed = parseDecisionBody(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  if (parsed.assigneeId) {
    const assignee = await prisma.user.findUnique({ where: { id: parsed.assigneeId }, select: { id: true, active: true, role: true } })
    const error = assigneeError(assignee, ticket, actorId)
    if (error) return NextResponse.json({ error }, { status: 400 })
  }
  if (parsed.solutionId && !(await prisma.solution.findUnique({ where: { id: parsed.solutionId }, select: { id: true } }))) {
    return NextResponse.json({ error: 'That solution does not exist.' }, { status: 400 })
  }

  try {
    await prisma.$transaction(tx => decideRequest(tx, request, parsed, actorId))
  } catch (err) {
    if (err instanceof EscalationConflict) return NextResponse.json({ error: err.message }, { status: 409 })
    throw err
  }

  await Promise.all([
    parsed.assigneeId ? notifyAssignments({ ticketId: request.ticketId, actorId, coEngineersAdded: [parsed.assigneeId] }) : null,
    notifyEscalation('ESCALATION_DECIDED', request.ticketId, actorId, [request.requestedById]),
  ]).catch(err => console.error('Escalation notifications failed', err))
  return NextResponse.json({ id: request.id, state: ACTION_STATE[parsed.action] })
}
