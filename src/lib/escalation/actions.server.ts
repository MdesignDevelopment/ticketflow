// Writes shared by the request routes: approving (the only way a ticket reaches L2), withdrawing and deciding.
import type { EscalationReason, EscalationVerdict, Prisma } from '@prisma/client'
import { idsForHistory } from '@/lib/co-engineers'
import { ACTION_STATE, type Action } from './routing'

type Tx = Prisma.TransactionClient

/**
 * Moves the ticket to L2 with the request's reason and marks the request APPROVED. Writes status directly: the
 * request was validated when it was made (Jira link, reason, evidence), so PATCH's checks are not re-run.
 * History rows match PATCH: one per changed field, written by `actorId`.
 */
export async function approveRequest(
  tx: Tx,
  request: { id: string; ticketId: string; reason: EscalationReason },
  actorId: string | null,
): Promise<void> {
  const now = new Date()
  const ticket = await tx.ticket.findUniqueOrThrow({
    where: { id: request.ticketId },
    select: { status: true, escalationReason: true },
  })
  const leavingStatus = ticket.status !== 'ESCALATED_TO_L2'
  await tx.ticket.update({
    where: { id: request.ticketId },
    data: {
      status: 'ESCALATED_TO_L2',
      escalationReason: request.reason,
      // Same as PATCH on any status change: on-hold details only belong to ON_HOLD.
      ...(leavingStatus ? { onHoldAt: null, onHoldReason: null, lastReminderAt: null } : {}),
    },
  })
  const history = [
    { field: 'status', oldValue: ticket.status as string | null, newValue: 'ESCALATED_TO_L2' },
    { field: 'escalationReason', oldValue: ticket.escalationReason as string | null, newValue: request.reason as string },
  ].filter(h => h.oldValue !== h.newValue)
  if (history.length > 0) {
    await tx.ticketHistory.createMany({
      data: history.map(h => ({ ...h, ticketId: request.ticketId, userId: actorId, createdAt: now })),
    })
  }
  await tx.escalationRequest.update({ where: { id: request.id }, data: { state: 'APPROVED', decidedAt: now } })
}

/** Withdraws a PENDING request. `auto` marks a withdrawal by the system. Returns false when it was no longer pending. */
export async function withdrawRequest(tx: Tx, requestId: string, auto: boolean): Promise<boolean> {
  const { count } = await tx.escalationRequest.updateMany({
    where: { id: requestId, state: 'PENDING' },
    data: { state: 'WITHDRAWN', autoWithdrawn: auto },
  })
  return count > 0
}

/** A write that lost to another change made at the same moment (the route answers 409). */
export class EscalationConflict extends Error {}

/** Adds `userId` as a co-engineer, with the same history row as PATCH and join. False when already owner or on it. */
async function addCoEngineer(tx: Tx, ticketId: string, userId: string, actorId: string, now: Date): Promise<boolean> {
  const ticket = await tx.ticket.findUniqueOrThrow({
    where: { id: ticketId },
    select: { engineerId: true, coEngineers: { select: { id: true } } },
  })
  const before = ticket.coEngineers.map(c => c.id)
  if (userId === ticket.engineerId || before.includes(userId)) return false
  await tx.ticket.update({ where: { id: ticketId }, data: { coEngineers: { connect: { id: userId } } } })
  await tx.ticketHistory.create({
    data: {
      ticketId, userId: actorId, field: 'coEngineers',
      oldValue: idsForHistory(before), newValue: idsForHistory([...before, userId]), createdAt: now,
    },
  })
  return true
}

/**
 * A reviewer's decision on a PENDING request: records it with a REVIEWER verdict (weight 1), then acts on the ticket.
 * The owner never moves: ASSIGN and SOLVE add a co-engineer. Throws EscalationConflict when the request is no longer
 * pending, or the assignee joined the ticket meanwhile.
 */
export async function decideRequest(
  tx: Tx,
  request: { id: string; ticketId: string; reason: EscalationReason },
  d: { action: Action; verdict: EscalationVerdict; note: string; assigneeId: string | null; solutionId: string | null },
  actorId: string,
): Promise<void> {
  const now = new Date()
  const { count } = await tx.escalationRequest.updateMany({
    where: { id: request.id, state: 'PENDING' },
    data: {
      state: ACTION_STATE[d.action],
      decidedById: actorId,
      decidedAt: now,
      decisionNote: d.note,
      assignedToId: d.assigneeId,
      solutionId: d.solutionId,
    },
  })
  if (count === 0) throw new EscalationConflict('This request was already decided.')
  await tx.escalationVerdictEntry.create({
    data: { requestId: request.id, verdict: d.verdict, source: 'REVIEWER', weight: 1, byId: actorId, note: d.note, createdAt: now },
  })
  if (d.action === 'APPROVE') {
    await approveRequest(tx, request, actorId)
  } else if (d.action === 'ASSIGN') {
    if (!(await addCoEngineer(tx, request.ticketId, d.assigneeId!, actorId, now))) {
      throw new EscalationConflict('This engineer already works on the ticket.')
    }
  } else if (d.action === 'SOLVE') {
    await addCoEngineer(tx, request.ticketId, actorId, actorId, now)
  }
}
