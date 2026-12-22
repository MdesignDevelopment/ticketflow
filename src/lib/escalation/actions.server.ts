// Writes shared by the request routes: approving (the only way a ticket reaches L2), withdrawing and deciding.
import type { EscalationReason, EscalationVerdict, Prisma } from '@prisma/client'
import { idsForHistory } from '@/lib/co-engineers'
import { jiraUrl } from '@/lib/jira-link'
import { descriptionWithJira } from './decision'
import { ACTION_STATE, type Action } from './routing'
import { outcomeAction } from './outcome'

type Tx = Prisma.TransactionClient

/** A write that lost to another change made at the same moment (the route answers 409). */
export class EscalationConflict extends Error {}

const TICKET_CHANGED = "The ticket changed: it's solved or archived."
const DESCRIPTION_CHANGED = 'The ticket description changed while this was being sent. Check it and try again.'

/**
 * Moves the ticket to L2 with the request's reason and marks the request APPROVED. Writes status directly, so PATCH's
 * checks are not re-run: the reason and evidence were validated when the request was made, and the Jira link is
 * required at approval (the reviewer's decision, the fast lane or an admin's self-approval, see approvalJira).
 * `addJiraLink` is a link sent with the approval: the description is made to lead with it (see descriptionWithJira),
 * guarded against a concurrent edit of the description. The ticket moves only while it is still open at L1, not
 * archived, and its description has a Jira link; otherwise it throws EscalationConflict. History rows match PATCH: one
 * per changed field, written by `actorId`.
 */
export async function approveRequest(
  tx: Tx,
  request: { id: string; ticketId: string; reason: EscalationReason },
  actorId: string | null,
  addJiraLink: string | null = null,
): Promise<void> {
  const now = new Date()
  const ticket = await tx.ticket.findUniqueOrThrow({
    where: { id: request.ticketId },
    select: { status: true, escalationReason: true, description: true },
  })
  const description = addJiraLink ? descriptionWithJira(ticket.description, addJiraLink) : ticket.description
  const newDescription = description !== ticket.description
  if (!jiraUrl(description)) throw new EscalationConflict(DESCRIPTION_CHANGED)
  const { count } = await tx.ticket.updateMany({
    where: {
      id: request.ticketId, archivedAt: null, status: { notIn: ['DONE', 'DONE_BY_L2', 'ESCALATED_TO_L2'] },
      // A description edited meanwhile is not overwritten.
      ...(newDescription ? { description: ticket.description } : {}),
    },
    data: {
      status: 'ESCALATED_TO_L2',
      escalationReason: request.reason,
      ...(newDescription ? { description } : {}),
      // Same as PATCH on any status change: on-hold details only belong to ON_HOLD.
      onHoldAt: null, onHoldReason: null, lastReminderAt: null,
    },
  })
  if (count === 0) throw new EscalationConflict(newDescription ? DESCRIPTION_CHANGED : TICKET_CHANGED)
  const history = [
    { field: 'status', oldValue: ticket.status as string | null, newValue: 'ESCALATED_TO_L2' as string | null },
    { field: 'escalationReason', oldValue: ticket.escalationReason as string | null, newValue: request.reason as string | null },
    { field: 'description', oldValue: ticket.description, newValue: description },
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
  if (count > 0) {
    const { ticketId } = await tx.escalationRequest.findUniqueOrThrow({ where: { id: requestId }, select: { ticketId: true } })
    await clearReviewNotifications(tx, ticketId)
  }
  return count > 0
}

/**
 * A request left PENDING: every reviewer's unread "requests L2" notification on the ticket is read, so none lingers
 * (a ticket has at most one pending request). Same idea as clearUnreadFor for assignments.
 */
async function clearReviewNotifications(tx: Tx, ticketId: string): Promise<void> {
  await tx.notification.updateMany({
    where: { ticketId, type: 'ESCALATION_REQUESTED', readAt: null },
    data: { readAt: new Date() },
  })
}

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
  d: {
    action: Action; verdict: EscalationVerdict; note: string; assigneeId: string | null; solutionId: string | null
    /** APPROVE: the Jira link to add to the description, if it is not there yet. */
    addJiraLink?: string | null
  },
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
  await clearReviewNotifications(tx, request.ticketId)
  await tx.escalationVerdictEntry.create({
    data: { requestId: request.id, verdict: d.verdict, source: 'REVIEWER', weight: 1, byId: actorId, note: d.note, createdAt: now },
  })
  if (d.action === 'APPROVE') {
    await approveRequest(tx, request, actorId, d.addJiraLink ?? null)
  } else if (d.action === 'ASSIGN') {
    if (!(await addCoEngineer(tx, request.ticketId, d.assigneeId!, actorId, now))) {
      throw new EscalationConflict('This engineer already works on the ticket.')
    }
  } else if (d.action === 'SOLVE') {
    await addCoEngineer(tx, request.ticketId, actorId, actorId, now)
  }
}

/**
 * Runs after a ticket's status or archived state changed, inside the same transaction: withdraws a stale PENDING
 * request, records the quiet L2 outcome as a VALID entry, or flags an approved-then-Done ticket for an admin verdict.
 */
export async function applyTicketChangeHooks(
  tx: Tx, ticketId: string, from: string, to: string, archiving: boolean,
): Promise<void> {
  const request = await tx.escalationRequest.findFirst({
    where: { ticketId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, state: true, sampled: true, selfApproved: true, decidedAt: true, verdicts: { select: { source: true } } },
  })
  if (!request) return
  // PATCH writes this change's history row after the transaction, so leaving L2 right now is checked via `from`.
  const wasAtL2Since = from === 'ESCALATED_TO_L2' ? true : request.decidedAt
    ? (await tx.ticketHistory.count({
        where: { ticketId, field: 'status', oldValue: 'ESCALATED_TO_L2', createdAt: { gt: request.decidedAt } },
      })) > 0
    : false
  const action = outcomeAction({
    from, to, archiving, wasAtL2Since,
    request: { state: request.state, sampled: request.sampled, selfApproved: request.selfApproved, hasReviewerEntry: request.verdicts.some(e => e.source === 'REVIEWER'),
      hasOutcomeEntry: request.verdicts.some(e => e.source === 'OUTCOME') },
  })
  if (action === 'withdraw') {
    await withdrawRequest(tx, request.id, true)
  } else if (action === 'outcomeValid') {
    await tx.escalationVerdictEntry.create({
      data: { requestId: request.id, verdict: 'VALID', source: 'OUTCOME', weight: 0.5, byId: null },
    })
  } else if (action === 'flagAdmin') {
    await tx.escalationRequest.update({ where: { id: request.id }, data: { needsAdminVerdict: true } })
  }
}
