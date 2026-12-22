import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { dateToYmd, parsePeriod, ymdToDate } from '@/lib/availability'
import { todayYmd } from '@/lib/availability.server'

/** Adds a period the signed-in engineer is away (leave or project work): no tickets are assigned to them then. */
export async function POST(req: NextRequest) {
  const session = await auth()
  const user = session?.user as { id?: string; role?: string } | undefined
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (user.role !== 'ADMIN' && user.role !== 'ENGINEER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const today = todayYmd()
  const existing = await prisma.unavailability.findMany({
    where: { userId: user.id, endDate: { gte: ymdToDate(today) } },
    select: { kind: true, startDate: true, endDate: true },
  })
  const parsed = parsePeriod(body, today, existing.map(p => ({ kind: p.kind, start: dateToYmd(p.startDate), end: dateToYmd(p.endDate) })))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const period = await prisma.unavailability.create({
    data: { userId: user.id, kind: parsed.kind, startDate: ymdToDate(parsed.start), endDate: ymdToDate(parsed.end), note: parsed.note },
    select: { id: true },
  })
  return NextResponse.json(period, { status: 201 })
}
