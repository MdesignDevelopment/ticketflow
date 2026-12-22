import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/report-api.server'
import { listReportExports } from '@/lib/report-archive.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Archive list (no file bytes). Any admin sees every export. `?year=2026&author=<userId>` filter it. */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const sp = req.nextUrl.searchParams
  const { rows, capped } = await listReportExports({ year: sp.get('year') ?? undefined, exportedById: sp.get('author') ?? undefined })
  return NextResponse.json({ exports: rows, capped }, { headers: { 'Cache-Control': 'no-store' } })
}
