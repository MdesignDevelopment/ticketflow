import { createElement } from 'react'
import { NextRequest, NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { parseTrendsFilters, trendsTicketWhere, NO_TOPIC } from '@/lib/export-filters'
import { DEFAULT_TREND_PERIOD, isTrendPeriod } from '@/lib/trend-periods'
import { getTrendsData } from '@/app/(app)/dashboard/trends/getTrendsData'
import TrendsDocument, { type TrendsPdfData } from '@/lib/report-pdf/TrendsDocument'

/** Ticket status words, as TicketPills shows them (that file is a client module; keep the two in step). */
const STATUS_WORDS: Record<string, string> = {
  NOT_YET_STARTED: 'Not started', IN_PROGRESS: 'In progress', REOPENED: 'Reopened', ON_HOLD: 'On hold',
  ESCALATED_TO_L2: 'Escalated to L2', DONE: 'Done', DONE_BY_L2: 'Done by L2',
}

/**
 * GET /api/dashboard/export-pdf?period=last12m&partner=…: the Trends page as a PDF, for a Trends period and the
 * export dialog's ticket filters (partner, subcontractor, engineer, status, topic). The period sets the dates, so
 * the dialog's time frame does not apply here.
 */
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const sp = req.nextUrl.searchParams
  const periodParam = sp.get('period')
  const period = isTrendPeriod(periodParam) ? periodParam : DEFAULT_TREND_PERIOD
  const f = parseTrendsFilters(sp)
  const filter = trendsTicketWhere(f, { from: null, to: null })
  const anyFilter = f.partners.length + f.subcontractors.length + f.engineerIds.length + f.statuses.length + f.topics.length > 0
  const now = new Date()

  const [data, engineers] = await Promise.all([
    getTrendsData(period, now, anyFilter ? filter : undefined),
    f.engineerIds.length ? prisma.user.findMany({ where: { id: { in: f.engineerIds } }, select: { name: true } }) : Promise.resolve([]),
  ])

  const bits: string[] = []
  if (f.partners.length) bits.push(`Partner ${f.partners.join(', ')}`)
  if (f.subcontractors.length) bits.push(`Subcontractor ${f.subcontractors.join(', ')}`)
  if (engineers.length) bits.push(`Engineer ${engineers.map(u => u.name).join(', ')}`)
  if (f.statuses.length) bits.push(`Status ${f.statuses.map(s => STATUS_WORDS[s] ?? s).join(', ')}`)
  if (f.topics.length) bits.push(`Topic ${f.topics.map(t => (t === NO_TOPIC ? 'No topic' : t)).join(', ')}`)

  const props: TrendsPdfData = {
    data,
    filterLine: bits.join(' · '),
    exportedBy: session.user?.name ?? 'TicketFlow',
    generatedAt: now,
  }
  const buffer = await renderToBuffer(createElement(TrendsDocument, props) as Parameters<typeof renderToBuffer>[0])
  const day = now.toISOString().slice(0, 10)

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="TicketFlow-trends-${period}-${day}${anyFilter ? '-filtered' : ''}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
