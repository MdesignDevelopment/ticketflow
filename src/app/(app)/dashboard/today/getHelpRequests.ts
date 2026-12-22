import { prisma } from '@/lib/prisma'
import { businessDaysSince } from '@/lib/business-days'

export interface HelpRequest {
  id: string
  ticketNumber: string
  partner: string
  topic: string | null
  /** The owner, who asked for help. */
  owner: string
  /** ISO time the help was asked. */
  askedAt: string
  /** Belgian business days since it was asked. */
  waitingDays: number
}

/**
 * Open tickets whose owner asked for help (see src/lib/co-engineers.ts), longest waiting first.
 * With `forUserId` (an engineer's My day), only the requests they can answer: not their own, not ones they already help on.
 */
export async function getHelpRequests(now: Date, opts: { forUserId?: string } = {}): Promise<HelpRequest[]> {
  const rows = await prisma.ticket.findMany({
    where: {
      helpRequestedAt: { not: null },
      isValidTicket: true,
      archivedAt: null,
      status: { notIn: ['DONE', 'DONE_BY_L2'] },
      ...(opts.forUserId ? { engineerId: { not: opts.forUserId }, coEngineers: { none: { id: opts.forUserId } } } : {}),
    },
    select: {
      id: true, ticketNumber: true, designPartner: true, issueTopic: true, helpRequestedAt: true,
      engineer: { select: { name: true } },
    },
    orderBy: { helpRequestedAt: 'asc' },
  })
  return rows.map(t => ({
    id: t.id,
    ticketNumber: t.ticketNumber,
    partner: t.designPartner,
    topic: t.issueTopic?.trim() || null,
    owner: t.engineer.name,
    askedAt: t.helpRequestedAt!.toISOString(),
    waitingDays: businessDaysSince(t.helpRequestedAt!, now),
  }))
}

export interface CoEngineerTicket {
  id: string
  ticketNumber: string
  partner: string
  status: string
  owner: string
  /** Assigned recently and the bell notification is still unread. */
  isNew: boolean
}

/** Open tickets the user works on as a co-engineer (owned by someone else), the newest assignments first. */
export async function getCoEngineerTickets(userId: string): Promise<CoEngineerTicket[]> {
  const rows = await prisma.ticket.findMany({
    where: {
      coEngineers: { some: { id: userId } },
      isValidTicket: true,
      archivedAt: null,
      status: { notIn: ['DONE', 'DONE_BY_L2'] },
    },
    select: {
      id: true, ticketNumber: true, designPartner: true, status: true, updatedAt: true,
      engineer: { select: { name: true } },
      notifications: { where: { userId, type: 'COENGINEER_ADDED' }, select: { createdAt: true, readAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
    },
  })
  const at = (r: (typeof rows)[number]) => (r.notifications[0]?.createdAt ?? r.updatedAt).getTime()
  return rows
    .sort((a, b) => at(b) - at(a))
    .map(r => ({
      id: r.id,
      ticketNumber: r.ticketNumber,
      partner: r.designPartner,
      status: r.status,
      owner: r.engineer.name,
      isNew: !!r.notifications[0] && !r.notifications[0].readAt,
    }))
}
