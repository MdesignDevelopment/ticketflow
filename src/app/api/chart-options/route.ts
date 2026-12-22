import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/report-api.server'
import { CHART_FIELDS, NONE_KEY, type ChartField } from '@/lib/custom-chart'
import { chartLabel } from '@/lib/custom-chart-labels'
import { TICKET_STATUS } from '@/components/ui/TicketPills'
import { ESCALATION_REASONS } from '@/lib/escalation-reasons'

const ENUMS: Partial<Record<ChartField, readonly string[]>> = {
  urgency: ['HIGH', 'MEDIUM', 'LOW', 'NOT_SPECIFIED'],
  issueType: ['MARLIN_ISSUE', 'COMSOF_ISSUE'],
  category: ['CATEGORY_1', 'CATEGORY_2', 'CATEGORY_3'],
  status: Object.keys(TICKET_STATUS),
  escalationReason: [...ESCALATION_REASONS, NONE_KEY],
}

/** The values each custom chart filter can take, with their words. */
export async function GET() {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const where = { isValidTicket: true, archivedAt: null }
  const [partners, subs, zones, topics, engineers] = await Promise.all([
    prisma.ticket.findMany({ where, distinct: ['designPartner'], select: { designPartner: true } }),
    prisma.ticket.findMany({ where, distinct: ['subcontractor'], select: { subcontractor: true } }),
    prisma.ticket.findMany({ where, distinct: ['popZone'], select: { popZone: true } }),
    prisma.ticket.findMany({ where, distinct: ['issueTopic'], select: { issueTopic: true } }),
    prisma.user.findMany({ where: { tickets: { some: where } }, select: { name: true }, orderBy: { name: 'asc' } }),
  ])
  const text = (list: Array<string | null>) => {
    const keys = [...new Set(list.map(v => v?.trim() || NONE_KEY))]
    return keys.sort((a, b) => (a === NONE_KEY ? 1 : b === NONE_KEY ? -1 : a.localeCompare(b)))
  }
  const keys: Record<ChartField, readonly string[]> = {
    designPartner: text(partners.map(p => p.designPartner)),
    subcontractor: text(subs.map(p => p.subcontractor)),
    popZone: text(zones.map(p => p.popZone)),
    issueTopic: text(topics.map(p => p.issueTopic)),
    engineer: text(engineers.map(e => e.name)),
    urgency: ENUMS.urgency!, issueType: ENUMS.issueType!, category: ENUMS.category!,
    status: ENUMS.status!, escalationReason: ENUMS.escalationReason!,
  }
  const options = Object.fromEntries(CHART_FIELDS.map(f => [f, keys[f].map(value => ({ value, label: chartLabel(f, value) }))]))
  return NextResponse.json({ options }, { headers: { 'Cache-Control': 'no-store' } })
}
