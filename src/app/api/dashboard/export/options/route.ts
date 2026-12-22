import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import type { ExportOptions } from '@/lib/export-filters'

/** Choices the Export dialog offers (partners, subcontractors, engineers, topics). */
export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [partners, subs, engineers, topics] = await Promise.all([
    prisma.ticket.findMany({ where: { isValidTicket: true }, distinct: ['designPartner'], select: { designPartner: true } }),
    prisma.ticket.findMany({
      where: { isValidTicket: true }, distinct: ['subcontractor'], select: { subcontractor: true },
    }),
    prisma.user.findMany({
      where: { active: true, role: { in: ['ENGINEER', 'ADMIN'] }, tickets: { some: { isValidTicket: true } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.issueTopic.findMany({ select: { name: true }, orderBy: { name: 'asc' } }),
  ])

  const sort = (a: string, b: string) => a.localeCompare(b)
  const body: ExportOptions = {
    partners: partners.map(p => p.designPartner).filter(Boolean).sort(sort),
    subcontractors: subs.map(s => s.subcontractor).filter(v => v.trim() !== '').sort(sort),
    engineers,
    topics: topics.map(t => t.name).sort(sort),
  }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
