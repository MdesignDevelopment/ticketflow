import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { canJoin, canWithdraw, idsForHistory } from '@/lib/co-engineers'
import { clearUnreadFor } from '@/lib/notifications.server'

type Params = { params: Promise<{ id: string }> }

/**
 * The signed-in engineer joins a ticket whose owner asked for help: they become a co-engineer, the owner stays,
 * and the help request is answered (cleared).
 */
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string; role?: string }

  const { id } = await params
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: { engineerId: true, helpRequestedAt: true, archivedAt: true, coEngineers: { select: { id: true } } },
  })
  if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const before = ticket.coEngineers.map(c => c.id)
  if (ticket.archivedAt || !canJoin(user, { ...ticket, coEngineerIds: before })) {
    const error = before.includes(user.id ?? '') ? 'You already work on this ticket.'
      : user.id === ticket.engineerId ? 'You own this ticket.'
      : !ticket.helpRequestedAt ? 'This ticket no longer asks for help.'
      : 'You cannot join this ticket.'
    return NextResponse.json({ error }, { status: 409 })
  }

  // Two engineers joining at the same moment both become co-engineers; that's fine.
  const now = new Date()
  await prisma.$transaction([
    prisma.ticket.update({
      where: { id },
      data: { coEngineers: { connect: { id: user.id! } }, helpRequestedAt: null },
    }),
    prisma.ticketHistory.createMany({
      data: [
        { ticketId: id, userId: user.id!, field: 'coEngineers', oldValue: idsForHistory(before), newValue: idsForHistory([...before, user.id!]), createdAt: now },
        { ticketId: id, userId: user.id!, field: 'helpRequestedAt', oldValue: ticket.helpRequestedAt!.toISOString(), newValue: null, createdAt: now },
      ],
    }),
  ])
  return NextResponse.json({ ok: true })
}

/** The signed-in co-engineer withdraws from an open ticket. The owner and the history stay as they are. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string }

  const { id } = await params
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: { status: true, coEngineers: { select: { id: true } } },
  })
  if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const before = ticket.coEngineers.map(c => c.id)
  if (!canWithdraw(user, { status: ticket.status, coEngineerIds: before })) {
    const error = !before.includes(user.id ?? '') ? 'You are not a co-engineer on this ticket.'
      : 'This ticket is solved: who worked on it stays on record.'
    return NextResponse.json({ error }, { status: 409 })
  }

  await prisma.$transaction([
    prisma.ticket.update({ where: { id }, data: { coEngineers: { disconnect: { id: user.id! } } } }),
    prisma.ticketHistory.create({
      data: { ticketId: id, userId: user.id!, field: 'coEngineers', oldValue: idsForHistory(before), newValue: idsForHistory(before.filter(i => i !== user.id)) },
    }),
  ])
  await clearUnreadFor(id, [user.id!]).catch(err => console.error('Clearing notifications failed', err))
  return NextResponse.json({ ok: true })
}
