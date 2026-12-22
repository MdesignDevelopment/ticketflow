import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { auth } from '@/lib/auth'
import { formatNumericDate } from '@/lib/business-days'
import { getTodayData } from '@/app/(app)/dashboard/today/getTodayData'
import { parseTodayFilters } from '@/lib/export-filters'
import { buildTodayWorkbook, isTodayExportFiltered } from '@/app/(app)/dashboard/today/exportWorkbook'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id?: string; role?: string }
  if (!user.id || (user.role !== 'ADMIN' && user.role !== 'ENGINEER')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const filters = parseTodayFilters(req.nextUrl.searchParams)
  // Engineers only ever get their own tickets, whatever the URL asks for; admins choose.
  const isEngineer = user.role === 'ENGINEER'
  if (isEngineer) filters.scope = 'mine'
  const scope = filters.scope
  const now = new Date()
  const data = await getTodayData({ scope, viewerId: user.id, now })
  if (isEngineer) {
    // The workload sheet compares engineers: keep only the engineer's own row.
    data.workload = data.workload.filter(w => w.id === user.id)
    data.suggestedEngineers = []
  }

  const buffer = XLSX.write(buildTodayWorkbook(data, filters), { type: 'buffer', bookType: 'xlsx' })
  // dd/mm/yyyy (Brussels) -> yyyy-mm-dd
  const day = formatNumericDate(now).split('/').reverse().join('-')
  const filename = `actions-required-${day}${scope === 'mine' ? '-mine' : ''}${isTodayExportFiltered(filters) ? '-filtered' : ''}.xlsx`

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
