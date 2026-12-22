// Writes shared by the request routes: approving (the only way a ticket reaches L2) and withdrawing.
import type { EscalationReason, Prisma } from '@prisma/client'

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
