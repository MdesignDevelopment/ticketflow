import { prisma } from '@/lib/prisma'
import { helpKey, onHoldKey, overdueKey } from '@/lib/notification-keys'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { isOverdue } from '@/lib/escalation/routing'
import { escalationBellItem } from '@/lib/escalation/review-view'
import NotificationBellClient, { type BellItem } from './NotificationBellClient'

/**
 * Header bell, unread items only: tickets assigned to the user (as owner or co-engineer, by someone else), help
 * requests from teammates, tickets on hold for more than 7 days, L2 requests to review, L2 decisions and contests, and
 * (admins) L2 requests pending past the overdue limit.
 */
export default async function NotificationBell({
  userId,
  isAdmin,
}: {
  userId: string
  isAdmin: boolean
}) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const [events, onHold, help, pendingL2, settings] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, readAt: null, ticket: { archivedAt: null } },
      select: {
        id: true, type: true, createdAt: true,
        actor: { select: { name: true } },
        ticket: { select: { id: true, ticketNumber: true, engineer: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.ticket.findMany({
      where: {
        ...(isAdmin ? {} : { engineerId: userId }),
        status: 'ON_HOLD',
        onHoldAt: { lte: sevenDaysAgo },
        archivedAt: null,
      },
      select: { id: true, ticketNumber: true, onHoldAt: true, engineer: { select: { name: true } } },
      orderBy: { onHoldAt: 'asc' },
    }),
    // Engineers see requests they can answer (not their own, not ones they already help on); admins see them all.
    prisma.ticket.findMany({
      where: {
        helpRequestedAt: { not: null },
        archivedAt: null,
        status: { notIn: ['DONE', 'DONE_BY_L2'] },
        ...(isAdmin ? {} : { engineerId: { not: userId }, coEngineers: { none: { id: userId } } }),
      },
      select: { id: true, ticketNumber: true, helpRequestedAt: true, engineer: { select: { name: true } } },
      orderBy: { helpRequestedAt: 'asc' },
    }),
    // Admins: pending L2 requests, to flag the overdue ones.
    isAdmin
      ? prisma.escalationRequest.findMany({
          where: { state: 'PENDING', ticket: { archivedAt: null } },
          select: { id: true, createdAt: true, requestedBy: { select: { name: true } }, ticket: { select: { id: true, ticketNumber: true } } },
          orderBy: { createdAt: 'asc' },
        })
      : [],
    isAdmin ? getDashboardSettings() : null,
  ])

  // Escalation notifications link to the request: the pending one to review, and who made the decided one.
  const l2TicketIds = [...new Set(events.filter(n => n.type !== 'TICKET_ASSIGNED' && n.type !== 'COENGINEER_ADDED').map(n => n.ticket.id))]
  const l2Requests = l2TicketIds.length
    ? await prisma.escalationRequest.findMany({
        where: { ticketId: { in: l2TicketIds } },
        select: { id: true, ticketId: true, state: true, requestedById: true },
      })
    : []
  const pendingOn = new Map(l2Requests.filter(r => r.state === 'PENDING').map(r => [r.ticketId, r.id]))
  const requestedOn = (ticketId: string) => l2Requests.some(r => r.ticketId === ticketId && r.requestedById === userId)

  const now = new Date()
  const overdue = settings
    ? pendingL2.filter(r => isOverdue(r.createdAt, now, settings.escOverdueHours, settings.escDayStartHour, settings.escDayEndHour))
    : []

  const helpItems = help.map(t => ({ t, key: helpKey(t.id, t.helpRequestedAt!) }))
  const holdItems = onHold.map(t => ({ t, key: onHoldKey(t.id, t.onHoldAt!) }))
  const overdueText = new Map(overdue.map(r => [r.id, `${r.requestedBy.name} requests L2 · waiting over ${settings!.escOverdueHours} business hours`]))
  const overdueItems = overdue.map(r => ({ r, key: overdueKey(r.id, r.createdAt) }))
  const keys = [...helpItems, ...holdItems, ...overdueItems].map(i => i.key)
  const read = keys.length
    ? new Set((await prisma.notificationRead.findMany({ where: { userId, key: { in: keys } }, select: { key: true } })).map(r => r.key))
    : new Set<string>()

  // One entry per L2 request: a request already listed "to review" takes the overdue wording instead of a second item.
  const reviewListed = new Set<string>()
  const items: BellItem[] = [
    ...events.flatMap((n): BellItem[] => {
      const base = { id: n.id, ticketId: n.ticket.id, ticketNumber: n.ticket.ticketNumber, since: n.createdAt.toISOString() }
      if (n.type === 'TICKET_ASSIGNED' || n.type === 'COENGINEER_ADDED') {
        return [{
          ...base,
          kind: 'assigned',
          text: n.type === 'TICKET_ASSIGNED'
            ? `${n.actor?.name ?? 'Someone'} assigned it to you`
            : `${n.actor?.name ?? 'Someone'} added you as co-engineer · ${n.ticket.engineer.name} owns it`,
        }]
      }
      const { kind, text } = escalationBellItem({ type: n.type, actorName: n.actor?.name ?? null, recipientIsRequester: requestedOn(n.ticket.id) })
      if (kind === 'review') {
        // Already decided or withdrawn by the time the reviewer looks: nothing left to review.
        const requestId = pendingOn.get(n.ticket.id)
        if (!requestId || reviewListed.has(requestId)) return []
        reviewListed.add(requestId)
        return [{ ...base, kind, text: overdueText.get(requestId) ?? text, href: `/review/${requestId}` }]
      }
      return [{ ...base, kind, text }]
    }),
    ...helpItems.filter(i => !read.has(i.key)).map(({ t, key }): BellItem => ({
      kind: 'help', id: key, ticketId: t.id, ticketNumber: t.ticketNumber,
      text: `${t.engineer.name} asks for help`, since: t.helpRequestedAt!.toISOString(),
    })),
    ...holdItems.filter(i => !read.has(i.key)).map(({ t, key }): BellItem => ({
      kind: 'onHold', id: key, ticketId: t.id, ticketNumber: t.ticketNumber,
      text: isAdmin ? t.engineer.name : null, since: t.onHoldAt!.toISOString(),
    })),
    ...overdueItems.filter(i => !read.has(i.key) && !reviewListed.has(i.r.id)).map(({ r, key }): BellItem => ({
      kind: 'overdue', id: key, ticketId: r.ticket.id, ticketNumber: r.ticket.ticketNumber, href: `/review/${r.id}`,
      text: overdueText.get(r.id)!, since: r.createdAt.toISOString(),
    })),
  ]

  return <NotificationBellClient items={items} />
}
