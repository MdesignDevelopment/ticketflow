import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/report-api.server'
import { buildReportPdf, ReportNotFoundError } from '@/lib/report-pdf'
import { archivedFileResponse } from '@/lib/report-archive-response.server'
import { EXPORT_MIME } from '@/lib/report-archive.server'

type Ctx = { params: Promise<{ id: string }> }

/** PDF export of a report. Any admin may export any report (draft or final); the file is also kept in the archive. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  try {
    const { buffer, filename } = await buildReportPdf(id)
    const report = await prisma.report.findUnique({ where: { id }, select: { id: true, title: true, fromDay: true, toDay: true, status: true } })
    if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
    return await archivedFileResponse({ report, format: 'PDF', buffer, filename, mimeType: EXPORT_MIME.PDF, exportedById: guard.userId })
  } catch (e) {
    if (e instanceof ReportNotFoundError) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
    console.error('Report PDF export failed', e)
    return NextResponse.json({ error: 'The PDF could not be generated.' }, { status: 500 })
  }
}
