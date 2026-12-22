import { NextResponse } from 'next/server'
import type { Report, ReportExportFormat } from '@prisma/client'
import { saveReportExport } from '@/lib/report-archive.server'

/** Saves the generated file to the archive, then returns the same bytes. A save failure never blocks the download. */
export async function archivedFileResponse(args: {
  report: Pick<Report, 'id' | 'title' | 'fromDay' | 'toDay' | 'status'>
  format: ReportExportFormat
  buffer: Buffer
  filename: string
  mimeType: string
  exportedById: string
}): Promise<NextResponse> {
  const headers: Record<string, string> = {
    'Content-Type': args.mimeType,
    'Content-Disposition': `attachment; filename="${args.filename}"`,
    'Content-Length': String(args.buffer.length),
    'Cache-Control': 'no-store',
    'Access-Control-Expose-Headers': 'X-Archive-Saved, X-Archive-Id',
  }
  try {
    const { id } = await saveReportExport(args)
    headers['X-Archive-Saved'] = 'true'
    headers['X-Archive-Id'] = id
  } catch (e) {
    console.error('Saving the report export to the archive failed', e)
    headers['X-Archive-Saved'] = 'false'
  }
  return new NextResponse(new Uint8Array(args.buffer), { status: 200, headers })
}
