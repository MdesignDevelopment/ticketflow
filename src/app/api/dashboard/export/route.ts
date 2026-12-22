import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { parseTrendsFilters } from '@/lib/export-filters'
import { buildTicketsXlsx } from '@/lib/tickets-xlsx'

/** GET /api/dashboard/export?frame=…&partner=…: the ticket list as a styled Excel workbook. */
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { buffer, filename } = await buildTicketsXlsx(parseTrendsFilters(req.nextUrl.searchParams), session.user?.name ?? '—')
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
