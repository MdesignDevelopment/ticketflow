import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { adminVerdictError, parseVerdictBody, verdictError } from '@/lib/escalation/decision'
import { EscalationConflict } from '@/lib/escalation/actions.server'
import { notifyEscalation } from '@/lib/notifications.server'

type Params = { params: Promise<{ id: string }> }

/**
 * An admin gives the verdict on an approved request nobody reviewed: a sampled fast-lane request or one flagged for an
 * admin verdict. Any verdict; the request itself stays approved.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string; role?: string }
  if (!user.id || user.role !== 'ADMIN') return NextResponse.json({ error: 'Only an admin can give this verdict.' }, { status: 403 })
  const actorId = user.id

  const parsed = parseVerdictBody(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { id } = await params
  const exists = await prisma.escalationRequest.findUnique({
    where: { id },
    select: { ticketId: true, requestedById: true, ticket: { select: { engineerId: true, coEngineers: { select: { id: true } } } } },
  })
  if (!exists) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const refused = adminVerdictError(user, exists.requestedById, {
    engineerId: exists.ticket.engineerId,
    coEngineerIds: exists.ticket.coEngineers.map(c => c.id),
  })
  if (refused) return NextResponse.json({ error: refused }, { status: 403 })

  try {
    // Serializable: the "no reviewer verdict yet" check reads other rows, so two admins at once must not both pass.
    await prisma.$transaction(async tx => {
      const r = await tx.escalationRequest.findUniqueOrThrow({
        where: { id },
        select: { state: true, sampled: true, needsAdminVerdict: true, _count: { select: { verdicts: { where: { source: 'REVIEWER' } } } } },
      })
      const error = verdictError({ ...r, hasReviewerVerdict: r._count.verdicts > 0 })
      if (error) throw new EscalationConflict(error)
      await tx.escalationVerdictEntry.create({
        data: { requestId: id, verdict: parsed.verdict, source: 'REVIEWER', weight: 1, byId: actorId, note: parsed.note },
      })
      await tx.escalationRequest.update({ where: { id }, data: { needsAdminVerdict: false } })
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  } catch (err) {
    if (err instanceof EscalationConflict) return NextResponse.json({ error: err.message }, { status: 409 })
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
      return NextResponse.json({ error: 'This request already has a verdict.' }, { status: 409 })
    }
    throw err
  }
  // The requester hears that their request was reviewed (they may contest it), never the verdict.
  await notifyEscalation('ESCALATION_DECIDED', exists.ticketId, actorId, [exists.requestedById])
    .catch(err => console.error('Escalation notifications failed', err))
  return NextResponse.json({ id, verdict: parsed.verdict })
}
