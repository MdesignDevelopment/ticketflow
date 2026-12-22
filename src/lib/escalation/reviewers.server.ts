import { prisma } from '@/lib/prisma'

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
    where: { active: true, id: { notIn: excluded }, OR: [{ role: 'ADMIN' }, { canReviewEscalations: true }] },
    select: { id: true },
  })
  return users.map(u => u.id)
}
