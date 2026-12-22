import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { buildReportSnapshot, loadEditableReport, requireAdmin, toSummary } from '@/lib/report-api.server'
import { storedBlocks } from '@/lib/report-blocks'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const found = await loadEditableReport(id, guard.userId)
  if ('error' in found) return found.error
  const r = found.report

  const now = new Date()
  const figures = await buildReportSnapshot(r, now)

  const res = await prisma.report.updateMany({
    where: { id, status: 'DRAFT', authorId: guard.userId },
    data: { status: 'FINAL', figures: figures as unknown as Prisma.InputJsonValue, finalizedAt: now },
  })
  if (res.count === 0) return NextResponse.json({ error: 'Final reports can’t be changed' }, { status: 409 })
  const updated = await prisma.report.findUniqueOrThrow({ where: { id }, include: { author: { select: { name: true } } } })
  const blocks = storedBlocks(updated.blocks, updated.bodyHtml)
  return NextResponse.json({ report: { ...toSummary(updated), bodyHtml: updated.bodyHtml, blocks }, figures })
}
