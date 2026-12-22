// Server-only: the report export archive (files are stored in the database).
import { prisma } from '@/lib/prisma'
import { brusselsYmd } from '@/lib/time-frames'
import type { Report, ReportExportFormat } from '@prisma/client'

export const ARCHIVE_LIST_CAP = 200

export const EXPORT_MIME: Record<ReportExportFormat, string> = {
  PDF: 'application/pdf',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

export interface ReportExportRow {
  id: string
  reportId: string | null
  reportTitle: string
  fromDay: string
  toDay: string
  reportStatus: 'DRAFT' | 'FINAL'
  format: ReportExportFormat
  filename: string
  size: number
  exportedById: string
  exportedByName: string
  createdAt: string
}

const LIST_SELECT = {
  id: true, reportId: true, reportTitle: true, fromDay: true, toDay: true, reportStatus: true, format: true,
  filename: true, size: true, exportedById: true, createdAt: true,
  exportedBy: { select: { name: true } },
} as const

export async function saveReportExport(input: {
  report: Pick<Report, 'id' | 'title' | 'fromDay' | 'toDay' | 'status'>
  format: ReportExportFormat
  buffer: Buffer
  filename: string
  mimeType?: string
  exportedById: string
}): Promise<{ id: string }> {
  const row = await prisma.reportExport.create({
    data: {
      reportId: input.report.id, reportTitle: input.report.title, fromDay: input.report.fromDay, toDay: input.report.toDay,
      reportStatus: input.report.status, format: input.format, filename: input.filename,
      mimeType: input.mimeType ?? EXPORT_MIME[input.format], size: input.buffer.length,
      data: new Uint8Array(input.buffer), exportedById: input.exportedById,
    },
    select: { id: true },
  })
  return row
}

/** Newest first, capped at ARCHIVE_LIST_CAP. Never loads the file bytes. */
export async function listReportExports(filter: { year?: string; exportedById?: string } = {}): Promise<{ rows: ReportExportRow[]; capped: boolean }> {
  const year = filter.year && /^\d{4}$/.test(filter.year) ? Number(filter.year) : null
  const rows = await prisma.reportExport.findMany({
    where: {
      ...(filter.exportedById ? { exportedById: filter.exportedById } : {}),
      ...(year ? { createdAt: { gte: new Date(`${year}-01-01T00:00:00+01:00`), lt: new Date(`${year + 1}-01-01T00:00:00+01:00`) } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: ARCHIVE_LIST_CAP + 1,
    select: LIST_SELECT,
  })
  const capped = rows.length > ARCHIVE_LIST_CAP
  return {
    capped,
    rows: rows.slice(0, ARCHIVE_LIST_CAP).map(r => ({
      id: r.id, reportId: r.reportId, reportTitle: r.reportTitle, fromDay: r.fromDay, toDay: r.toDay,
      reportStatus: r.reportStatus, format: r.format, filename: r.filename, size: r.size,
      exportedById: r.exportedById, exportedByName: r.exportedBy.name, createdAt: r.createdAt.toISOString(),
    })),
  }
}

/** Years (Brussels calendar year) that have exports, and the admins who exported. For the filters. */
export async function getArchiveFilterOptions(): Promise<{ years: string[]; authors: { id: string; name: string }[] }> {
  const [dates, authors] = await Promise.all([
    prisma.reportExport.findMany({ select: { createdAt: true }, orderBy: { createdAt: 'desc' } }),
    prisma.user.findMany({ where: { reportExports: { some: {} } }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ])
  const years = [...new Set(dates.map(d => brusselsYmd(d.createdAt).slice(0, 4)))]
  return { years, authors }
}

export async function getReportExportFile(id: string) {
  return prisma.reportExport.findUnique({ where: { id }, select: { id: true, filename: true, mimeType: true, size: true, data: true } })
}

export type DeleteExportResult = 'deleted' | 'not-found' | 'forbidden'

/** Only the person who exported the file may delete it. */
export async function deleteReportExport(id: string, userId: string): Promise<DeleteExportResult> {
  const row = await prisma.reportExport.findUnique({ where: { id }, select: { exportedById: true } })
  if (!row) return 'not-found'
  if (row.exportedById !== userId) return 'forbidden'
  const { count } = await prisma.reportExport.deleteMany({ where: { id, exportedById: userId } })
  return count ? 'deleted' : 'not-found'
}
