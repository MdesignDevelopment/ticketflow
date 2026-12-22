import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { notifyEscalation } from '@/lib/notifications.server'
import { contestError, contestRecipients, parseContestBody, parseVerdictBody, settleError } from '@/lib/escalation/decision'

type Params = { params: Promise<{ id: string }> }

/** The requester contests the decision on their request, once, within the contest window. Admins are told. */
export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string }

  const { id } = await params
  const request = await prisma.escalationRequest.findUnique({
    where: { id },
    select: {
      ticketId: true, requestedById: true, decidedById: true, state: true, decidedAt: true, contestedAt: true,
      ticket: { select: { engineerId: true, coEngineers: { select: { id: true } } } },
      verdicts: { where: { source: 'REVIEWER' }, orderBy: { createdAt: 'desc' }, take: 1, select: { byId: true, createdAt: true } },
    },
  })
  if (!request) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!user.id || user.id !== request.requestedById) {
    return NextResponse.json({ error: 'Only the engineer who made the request can contest it.' }, { status: 403 })
  }

  const parsed = parseContestBody(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const now = new Date()
  const { escContestDays } = await getDashboardSettings()
  const reviewed = request.verdicts[0] ?? null
  const error = contestError({ ...request, reviewedAt: reviewed?.createdAt ?? null }, now, escContestDays)
  if (error) return NextResponse.json({ error }, { status: 409 })

  // Contest once: only the first of two simultaneous contests sets contestedAt.
  const { count } = await prisma.escalationRequest.updateMany({
    where: { id, contestedAt: null },
    data: { contestedAt: now, contestNote: parsed.note },
  })
  if (count === 0) return NextResponse.json({ error: 'This decision was already contested.' }, { status: 409 })

  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', active: true }, select: { id: true } })
  await notifyEscalation(
    'ESCALATION_DECIDED', request.ticketId, user.id,
    contestRecipients(admins.map(a => a.id), [request.decidedById, reviewed?.byId ?? null], request.requestedById, {
      engineerId: request.ticket.engineerId,
      coEngineerIds: request.ticket.coEngineers.map(c => c.id),
    }),
  ).catch(err => console.error('Escalation notifications failed', err))
  return NextResponse.json({ id, contestedAt: now.toISOString() })
}

/**
 * An admin other than the decider (or the verdict's author) settles an open contest with a new verdict. The old
 * verdict entry stays. The admins' contest notifications are read, and the requester hears it was reviewed.
 */
export async function PUT(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string; role?: string }

  const { id } = await params
  const request = await prisma.escalationRequest.findUnique({
    where: { id },
    select: {
      ticketId: true, requestedById: true, decidedById: true, contestedAt: true, contestResolvedAt: true,
      ticket: { select: { engineerId: true, coEngineers: { select: { id: true } } } },
      verdicts: { where: { source: 'REVIEWER' }, orderBy: { createdAt: 'desc' }, take: 1, select: { byId: true } },
    },
  })
  if (!request) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const refused = settleError({ ...request, reviewedById: request.verdicts[0]?.byId ?? null }, user, {
    engineerId: request.ticket.engineerId,
    coEngineerIds: request.ticket.coEngineers.map(c => c.id),
  })
  if (refused) return NextResponse.json({ error: refused.error }, { status: refused.status })
  const actorId = user.id!

  const parsed = parseVerdictBody(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const now = new Date()
  const settled = await prisma.$transaction(async tx => {
    // Only the first of two simultaneous settlements closes the contest; the other writes nothing.
    const { count } = await tx.escalationRequest.updateMany({
      where: { id, contestedAt: { not: null }, contestResolvedAt: null },
      data: { contestResolvedById: actorId, contestResolvedAt: now },
    })
    if (count === 0) return false
    await tx.escalationVerdictEntry.create({
      data: { requestId: id, verdict: parsed.verdict, source: 'CONTEST', weight: 1, byId: actorId, note: parsed.note, createdAt: now },
    })
    // The contest is settled for every admin: their "contests an L2 decision" items leave the bell.
    await tx.notification.updateMany({
      where: {
        ticketId: request.ticketId, type: 'ESCALATION_DECIDED', readAt: null,
        actorId: request.requestedById, userId: { not: request.requestedById },
      },
      data: { readAt: now },
    })
    return true
  })
  if (!settled) return NextResponse.json({ error: 'There is no open contest.' }, { status: 409 })
  // The bell says the contest was reviewed, never the verdict.
  await notifyEscalation('ESCALATION_DECIDED', request.ticketId, actorId, [request.requestedById])
    .catch(err => console.error('Escalation notifications failed', err))
  return NextResponse.json({ id, verdict: parsed.verdict })
}
