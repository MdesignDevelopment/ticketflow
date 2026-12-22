import { prisma } from '@/lib/prisma'
import { canReview } from './review-view'

/**
 * Who may decide a request on this ticket: active admins and users allowed to review escalations, minus the
 * requester, the owner and the co-engineers (nobody decides their own request or one on their own ticket).
 */
export async function eligibleReviewerIds(
  ticket: { engineerId: string; coEngineerIds: string[] },
  requesterId: string,
): Promise<string[]> {
  const excluded = [...new Set([requesterId, ticket.engineerId, ...ticket.coEngineerIds])]
  const users = await prisma.user.findMany({
    where: { active: true, id: { notIn: excluded }, OR: [{ role: 'ADMIN' }, { role: 'ENGINEER', canReviewEscalations: true }] },
    select: { id: true },
  })
  return users.map(u => u.id)
}

/** The viewer as a reviewer, read from the DB (the session does not carry the flag). Null when they may not review. */
export async function reviewerOf(userId: string | null | undefined): Promise<{ id: string; isAdmin: boolean } | null> {
  if (!userId) return null
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { active: true, role: true, canReviewEscalations: true } })
  if (!u || !canReview(u)) return null
  return { id: userId, isAdmin: u.role === 'ADMIN' }
}

/** Pending requests this reviewer may decide (the same rule as eligibleReviewerIds), for the nav badge. One query. */
export function pendingReviewCount(reviewerId: string): Promise<number> {
  return prisma.escalationRequest.count({
    where: {
      state: 'PENDING',
      requestedById: { not: reviewerId },
      ticket: { archivedAt: null, engineerId: { not: reviewerId }, coEngineers: { none: { id: reviewerId } } },
    },
  })
}
