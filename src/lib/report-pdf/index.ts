/**
 * Server-only: renders a report to a PDF (A4 portrait, M.Design palette). Draft reports are recalculated, final
 * reports use their frozen snapshot, exactly like the report page.
 */
import { createElement } from 'react'
import { renderToBuffer } from '@react-pdf/renderer'
import { prisma } from '@/lib/prisma'
import { buildReportSnapshot } from '@/lib/report-api.server'
import { readSnapshot } from '@/lib/report-snapshot'
import { sanitizeReportHtml, IMAGE_HOST_PREFIX } from '@/lib/report-html'
import { DEFAULT_SETTINGS } from '@/lib/dashboard-settings'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { metricDefinition, type MetricId } from '@/lib/metric-definitions'
import { storedBlocks } from '@/lib/report-blocks'
import { collectImageSrcs, parseReportHtml } from './html-nodes'
import type { ImageMap, LoadedImage } from './RichText'
import ReportDocument, { type ReportPdfData } from './ReportDocument'

export class ReportNotFoundError extends Error {
  constructor() { super('Report not found') }
}

const DEFINITION_IDS: MetricId[] = ['week', 'received', 'solved', 'completionRate', 'resolutionTime', 'backlog', 'completionSplit']
const IMAGE_TIMEOUT_MS = 8000
const IMAGE_MAX_BYTES = 12 * 1024 * 1024

export function reportPdfFilename(fromDay: string, toDay: string, status: 'DRAFT' | 'FINAL'): string {
  return `TicketFlow-report-${fromDay}_${toDay}${status === 'DRAFT' ? '-DRAFT' : ''}.pdf`
}

function sniff(buf: Buffer): LoadedImage['format'] | null {
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) return 'jpg'
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  return null
}

async function fetchOne(url: string): Promise<LoadedImage | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS), redirect: 'error' })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > IMAGE_MAX_BYTES) return null
    const format = sniff(buf)
    return format ? { data: buf, format } : null
  } catch {
    return null
  }
}

/** Downscaled copy from Cloudinary (a PDF page is at most ~500 pt wide); the original URL is the fallback. */
const resized = (url: string) => url.replace('/image/upload/', '/image/upload/w_1600,c_limit/')

/** Loads every image in parallel; a failure becomes `null` (the PDF shows a placeholder), never an error. */
async function loadImages(srcs: string[]): Promise<ImageMap> {
  const map: ImageMap = new Map()
  await Promise.all(srcs.map(async src => {
    if (!src.startsWith(IMAGE_HOST_PREFIX)) { map.set(src, null); return }
    const small = resized(src)
    map.set(src, (small !== src ? await fetchOne(small) : null) ?? (await fetchOne(src)))
  }))
  return map
}

export async function buildReportPdf(reportId: string, now: Date = new Date()): Promise<{ buffer: Buffer; filename: string }> {
  const report = await prisma.report.findUnique({ where: { id: reportId }, include: { author: { select: { name: true } } } })
  if (!report) throw new ReportNotFoundError()

  const [figures, settings] = await Promise.all([
    report.status === 'FINAL' ? Promise.resolve(readSnapshot(report.figures)) : buildReportSnapshot(report, now),
    getDashboardSettings().catch(() => DEFAULT_SETTINGS),
  ])
  const blocks = storedBlocks(report.blocks, report.bodyHtml)
  const imageSrcs = new Set<string>()
  for (const b of blocks) {
    if (b.type === 'text') for (const src of collectImageSrcs(parseReportHtml(sanitizeReportHtml(b.html)))) imageSrcs.add(src)
    if (b.type === 'image' && b.src) imageSrcs.add(b.src)
  }
  const images = await loadImages([...imageSrcs])

  const data: ReportPdfData = {
    title: report.title,
    fromDay: report.fromDay, toDay: report.toDay, prevFromDay: report.prevFromDay, prevToDay: report.prevToDay,
    status: report.status,
    authorName: report.author.name,
    frozenAt: report.finalizedAt,
    generatedAt: now,
    figures, blocks, images,
    definitions: DEFINITION_IDS.map(id => metricDefinition(id, settings)),
  }
  const buffer = await renderToBuffer(createElement(ReportDocument, { data }) as Parameters<typeof renderToBuffer>[0])
  return { buffer, filename: reportPdfFilename(report.fromDay, report.toDay, report.status) }
}
