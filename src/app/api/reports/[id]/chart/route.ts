import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/report-api.server'
import { sanitizeChartConfig } from '@/lib/custom-chart'
import { getChartResult } from '@/lib/report-figures.server'

type Ctx = { params: Promise<{ id: string }> }

/** A custom chart calculated live for the report's period: the editor's preview while the settings change. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const report = await prisma.report.findUnique({ where: { id }, select: { fromDay: true, toDay: true } })
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
  const body = await req.json().catch(() => null)
  const config = sanitizeChartConfig(body?.config)
  if (!config) return NextResponse.json({ error: 'Invalid chart settings.' }, { status: 400 })
  const chart = await getChartResult({ from: report.fromDay, to: report.toDay }, config)
  return NextResponse.json({ chart }, { headers: { 'Cache-Control': 'no-store' } })
}
