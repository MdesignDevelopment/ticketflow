import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/report-api.server'
import { buildReportXlsx } from '@/lib/report-xlsx'
import { archivedFileResponse } from '@/lib/report-archive-response.server'
import { EXPORT_MIME } from '@/lib/report-archive.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const report = await prisma.report.findUnique({ where: { id }, select: { id: true, title: true, fromDay: true, toDay: true, status: true } })
  if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
  const { buffer, filename } = await buildReportXlsx(id)
  return archivedFileResponse({ report, format: 'XLSX', buffer, filename, mimeType: EXPORT_MIME.XLSX, exportedById: guard.userId })
}
