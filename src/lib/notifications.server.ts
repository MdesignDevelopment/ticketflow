import { prisma } from '@/lib/prisma'

/**
 * Bell notifications for assignments. Nobody is notified of their own action: an engineer who creates their own
 * ticket, or an owner who adds themselves, gets nothing.
 */
export async function notifyAssignments(opts: {
  ticketId: string
  /** Who made the change (the signed-in user). */
  actorId: string | null | undefined
  /** The new owner, when the ticket was created for or moved to someone. */
  owner?: string | null
  /** Users just added as co-engineers. */
  coEngineersAdded?: string[]
}) {
  const actor = opts.actorId ?? null
  const rows = [
    ...(opts.owner && opts.owner !== actor ? [{ userId: opts.owner, type: 'TICKET_ASSIGNED' as const }] : []),
    ...(opts.coEngineersAdded ?? []).filter(id => id !== actor).map(userId => ({ userId, type: 'COENGINEER_ADDED' as const })),
  ]
  if (rows.length === 0) return
  await prisma.notification.createMany({ data: rows.map(r => ({ ...r, ticketId: opts.ticketId, actorId: actor })) })
}

/** Bell notifications about an escalation request: new (to reviewers) or decided (to the engineers). Never to the actor. */
export async function notifyEscalation(
  type: 'ESCALATION_REQUESTED' | 'ESCALATION_DECIDED',
  ticketId: string,
  actorId: string | null | undefined,
  userIds: string[],
) {
  const actor = actorId ?? null
  const recipients = [...new Set(userIds)].filter(id => id !== actor)
  if (recipients.length === 0) return
  await prisma.notification.createMany({ data: recipients.map(userId => ({ userId, type, ticketId, actorId: actor })) })
}

/** Drops unread notifications of users no longer on the ticket (removed co-engineer, previous owner). */
export async function clearUnreadFor(ticketId: string, userIds: string[]) {
  if (userIds.length === 0) return
  await prisma.notification.deleteMany({ where: { ticketId, userId: { in: userIds }, readAt: null } })
}
