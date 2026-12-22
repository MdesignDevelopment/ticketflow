import { prisma } from '@/lib/prisma'
import { helpKey, onHoldKey } from '@/lib/notification-keys'
import NotificationBellClient, { type BellItem } from './NotificationBellClient'

/**
 * Header bell, unread items only: tickets assigned to the user (as owner or co-engineer, by someone else), help
 * requests from teammates, and tickets on hold for more than 7 days.
 */
export default async function NotificationBell({
  userId,
  isAdmin,
}: {
  userId: string
  isAdmin: boolean
}) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const [events, onHold, help] = await Promise.all([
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
  ])

  const helpItems = help.map(t => ({ t, key: helpKey(t.id, t.helpRequestedAt!) }))
  const holdItems = onHold.map(t => ({ t, key: onHoldKey(t.id, t.onHoldAt!) }))
  const keys = [...helpItems, ...holdItems].map(i => i.key)
  const read = keys.length
    ? new Set((await prisma.notificationRead.findMany({ where: { userId, key: { in: keys } }, select: { key: true } })).map(r => r.key))
    : new Set<string>()

  const items: BellItem[] = [
    ...events.map((n): BellItem => ({
      kind: 'assigned',
      id: n.id,
      ticketId: n.ticket.id,
      ticketNumber: n.ticket.ticketNumber,
      text: n.type === 'TICKET_ASSIGNED'
        ? `${n.actor?.name ?? 'Someone'} assigned it to you`
        : `${n.actor?.name ?? 'Someone'} added you as co-engineer · ${n.ticket.engineer.name} owns it`,
      since: n.createdAt.toISOString(),
    })),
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
