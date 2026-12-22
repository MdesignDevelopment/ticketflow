import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/report-api.server'
import { checkSavedChart, listSavedCharts } from '@/lib/saved-charts.server'

type Ctx = { params: Promise<{ id: string }> }

/** Renames a saved chart and/or replaces its settings. Any admin may (the library is shared). */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const checked = checkSavedChart(await req.json().catch(() => null), { requireAll: false })
  if ('error' in checked) return NextResponse.json({ error: checked.error }, { status: 400 })
  const { name, config } = checked.data
  const res = await prisma.savedChart.updateMany({
    where: { id },
    data: { ...(name ? { name } : {}), ...(config ? { config: config as unknown as Prisma.InputJsonValue } : {}) },
  })
  if (res.count === 0) return NextResponse.json({ error: 'Saved chart not found' }, { status: 404 })
  const chart = (await listSavedCharts()).find(c => c.id === id)
  return NextResponse.json({ chart })
}

/** Removes a chart from the library. Reports that use it keep their own copy. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const res = await prisma.savedChart.deleteMany({ where: { id } })
  if (res.count === 0) return NextResponse.json({ error: 'Saved chart not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
