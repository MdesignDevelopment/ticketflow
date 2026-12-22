import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/report-api.server'
import { checkSavedChart, listSavedCharts } from '@/lib/saved-charts.server'

export async function GET() {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  return NextResponse.json({ charts: await listSavedCharts() }, { headers: { 'Cache-Control': 'no-store' } })
}

/** Saves a chart to the shared library. */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const checked = checkSavedChart(await req.json().catch(() => null), { requireAll: true })
  if ('error' in checked) return NextResponse.json({ error: checked.error }, { status: 400 })
  const created = await prisma.savedChart.create({
    data: { name: checked.data.name!, config: checked.data.config as unknown as Prisma.InputJsonValue, createdById: guard.userId },
    select: { id: true },
  })
  const chart = (await listSavedCharts()).find(c => c.id === created.id)
  return NextResponse.json({ chart }, { status: 201 })
}
