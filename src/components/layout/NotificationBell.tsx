import { prisma } from '@/lib/prisma'
import { helpKey, onHoldKey, overdueKey } from '@/lib/notification-keys'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { isOverdue } from '@/lib/escalation/routing'
import { decidedBellItem, escalationBellItem, mergeL2BellEntries, type BellRequest } from '@/lib/escalation/review-view'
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
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

  const [events, onHold, help, pendingL2, settings] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, readAt: null, ticket: { archivedAt: null } },
      select: {
        id: true, type: true, createdAt: true, actorId: true,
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

  // Escalation notifications link to the request: the pending one to review, and the one a decision or contest is about.
  const l2TicketIds = [...new Set(events.filter(n => n.type !== 'TICKET_ASSIGNED' && n.type !== 'COENGINEER_ADDED').map(n => n.ticket.id))]
  const l2Requests = l2TicketIds.length
    ? await prisma.escalationRequest.findMany({
        where: { ticketId: { in: l2TicketIds } },
        select: {
          id: true, ticketId: true, state: true, createdAt: true, requestedById: true, decidedById: true,
          contestedAt: true, contestResolvedById: true,
          verdicts: { where: { source: 'REVIEWER' }, orderBy: { createdAt: 'desc' }, take: 1, select: { byId: true } },
        },
        orderBy: { createdAt: 'desc' },
      })
    : []
  const pendingOn = new Map(l2Requests.filter(r => r.state === 'PENDING').map(r => [r.ticketId, r.id]))
  const requestsOn = (ticketId: string): BellRequest[] => l2Requests
    .filter(r => r.ticketId === ticketId)
    .map(r => ({ ...r, reviewedById: r.verdicts[0]?.byId ?? null }))

  const overdue = settings
    ? pendingL2.filter(r => isOverdue(r.createdAt, now, settings.escOverdueHours, settings.escDayStartHour, settings.escDayEndHour))
    : []

  const overdueText = new Map(overdue.map(r => [r.id, `${r.requestedBy.name} requests L2 · waiting over ${settings!.escOverdueHours} business hours`]))
  const overdueKeys = overdue.map(r => ({ requestId: r.id, key: overdueKey(r.id, r.createdAt) }))
  const helpItems = help.map(t => ({ t, key: helpKey(t.id, t.helpRequestedAt!) }))
  const holdItems = onHold.map(t => ({ t, key: onHoldKey(t.id, t.onHoldAt!) }))
  const keys = [...helpItems, ...holdItems, ...overdueKeys].map(i => i.key)
  const read = keys.length
    ? new Set((await prisma.notificationRead.findMany({ where: { userId, key: { in: keys } }, select: { key: true } })).map(r => r.key))
    : new Set<string>()

  // One entry per pending L2 request: its "requests L2" notifications and its overdue reminder, marked read together.
  const toReview = events.filter(n => n.type === 'ESCALATION_REQUESTED')
  const l2Entries = mergeL2BellEntries(
    toReview.map(n => ({ id: n.id, ticketId: n.ticket.id })),
    pendingOn,
    overdueKeys.map(o => ({ ...o, read: read.has(o.key) })),
  )
  const eventById = new Map(toReview.map(n => [n.id, n]))
  const overdueById = new Map(overdue.map(r => [r.id, r]))

  const items: BellItem[] = [
    ...l2Entries.map((e): BellItem => {
      const n = e.ids.length ? eventById.get(e.ids[0])! : null
      const r = overdueById.get(e.requestId)
      const marks = { ids: e.ids, keys: e.keys }
      if (n) {
        const { text } = escalationBellItem({ type: 'ESCALATION_REQUESTED', actorName: n.actor?.name ?? null, recipientIsRequester: false })
        return {
          kind: 'review', id: n.id, ticketId: n.ticket.id, ticketNumber: n.ticket.ticketNumber, href: `/review/${e.requestId}`,
          text: e.overdue ? overdueText.get(e.requestId)! : text, since: n.createdAt.toISOString(), marks,
        }
      }
      return {
        kind: 'overdue', id: e.keys[0], ticketId: r!.ticket.id, ticketNumber: r!.ticket.ticketNumber, href: `/review/${e.requestId}`,
        text: overdueText.get(e.requestId)!, since: r!.createdAt.toISOString(), marks,
      }
    }),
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
      if (n.type !== 'ESCALATION_DECIDED') return [] // ESCALATION_REQUESTED: merged above.
      const item = decidedBellItem({ createdAt: n.createdAt, actorId: n.actorId, actorName: n.actor?.name ?? null }, userId, requestsOn(n.ticket.id))
      // An admin settles a contest on the request page; the requester follows their request on the ticket.
      const href = item.contest && isAdmin && item.requestId ? `/review/${item.requestId}` : undefined
      return [{ ...base, kind: 'decided', text: item.text, ...(href ? { href } : {}) }]
    }),
    ...helpItems.filter(i => !read.has(i.key)).map(({ t, key }): BellItem => ({
      kind: 'help', id: key, ticketId: t.id, ticketNumber: t.ticketNumber,
      text: `${t.engineer.name} asks for help`, since: t.helpRequestedAt!.toISOString(),
    })),
    ...holdItems.filter(i => !read.has(i.key)).map(({ t, key }): BellItem => ({
      kind: 'onHold', id: key, ticketId: t.id, ticketNumber: t.ticketNumber,
      text: isAdmin ? t.engineer.name : null, since: t.onHoldAt!.toISOString(),
    })),
  ]

  return <NotificationBellClient items={items} />
}
