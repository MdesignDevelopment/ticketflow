import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'

type Params = { params: Promise<{ id: string }> }

/** Records that the confirmation email was sent to the partner. Only the first call counts. */
export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = (session.user as { role?: string }).role
  if (role === 'EXTERN' || role === 'EXTERN_PLUS') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id } = await params
  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { firstReplyAt: true } })
  if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (ticket.firstReplyAt) return NextResponse.json({ firstReplyAt: ticket.firstReplyAt.toISOString() })

  const now = new Date()
  // Conditional update so two concurrent calls cannot overwrite each other.
  const { count } = await prisma.ticket.updateMany({ where: { id, firstReplyAt: null }, data: { firstReplyAt: now } })
  if (count === 0) {
    const latest = await prisma.ticket.findUnique({ where: { id }, select: { firstReplyAt: true } })
    return NextResponse.json({ firstReplyAt: (latest?.firstReplyAt ?? now).toISOString() })
  }
  return NextResponse.json({ firstReplyAt: now.toISOString() })
}
