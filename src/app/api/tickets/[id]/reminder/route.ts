import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'

type Params = { params: Promise<{ id: string }> }

/** Records that a reminder was sent for an on-hold ticket. */
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = session.user as { id?: string; role?: string }
  const role = user.role
  if (role !== 'ADMIN' && role !== 'ENGINEER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id } = await params
  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { status: true, lastReminderAt: true } })
  if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (ticket.status !== 'ON_HOLD') return NextResponse.json({ error: 'Only tickets on hold get reminders.' }, { status: 400 })

  const now = new Date()
  const userId = user.id ?? null
  await prisma.$transaction([
    prisma.ticket.update({ where: { id }, data: { lastReminderAt: now } }),
    prisma.ticketHistory.create({
      data: {
        ticketId: id,
        userId,
        field: 'lastReminderAt',
        oldValue: ticket.lastReminderAt ? ticket.lastReminderAt.toISOString() : null,
        newValue: now.toISOString(),
      },
    }),
  ])

  return NextResponse.json({ lastReminderAt: now.toISOString() })
}
