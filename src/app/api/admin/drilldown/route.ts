import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { toDrilldownRow } from '@/lib/drilldown'

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // The middleware lets EXTERN_PLUS reach /api/admin/*, so check the role here.
  if ((session.user as { role?: string }).role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
  const ids = (body as { ids?: unknown } | null)?.ids
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 2000 || !ids.every(i => typeof i === 'string' && i.length > 0 && i.length <= 100)) {
    return NextResponse.json({ error: 'ids must be 1-2000 strings' }, { status: 400 })
  }

  const tickets = await prisma.ticket.findMany({
    where: { id: { in: ids as string[] } },
    select: {
      id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true,
      engineer: { select: { name: true } },
      receivedAt: true, createdAt: true, solvedAt: true, actualEnd: true,
    },
  })
  const now = new Date()
  const rows = tickets.map(t => toDrilldownRow(t, now)).sort((a, b) => b.ageDays - a.ageDays)
  return NextResponse.json({ rows })
}
