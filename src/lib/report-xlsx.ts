/**
 * Excel export of a report (server only). Same snapshot as the screen: a draft is recalculated on export, a final
 * report reads its frozen figures. Styled with the M.Design tokens and fonts through the shared helpers of
 * src/lib/xlsx-ds.ts.
 */
import ExcelJS from 'exceljs'
import {
  XC as C, xborder as border, xfill as fill, xfont as font, ymdDate, newSheet, addTable, note,
  DATE_FMT, PCT_FMT, DEC_FMT, INT_FMT, type XCell as Cell, type XCol as Col,
} from '@/lib/xlsx-ds'
import { prisma } from '@/lib/prisma'
import { buildReportSnapshot } from '@/lib/report-api.server'
import { readSnapshot, type ReportSnapshot } from '@/lib/report-snapshot'
import { storedBlocks } from '@/lib/report-blocks'
import { CHART_MEASURE_INFO, defaultChartTitle } from '@/lib/custom-chart'
import { chartFilterText } from '@/lib/custom-chart-labels'
import { formatRangeText } from '@/lib/report-frames'
import { formatNumericDate, formatNumericDateTime } from '@/lib/business-days'
import { brusselsYmd } from '@/lib/time-frames'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { metricDefinition, type MetricId } from '@/lib/metric-definitions'
import { statusLabel } from '@/components/ui/TicketPills'
import {
  allTicketIds, buildTicketRows, compareFigure, htmlToBlocks, reportXlsxFilename, ticketGroups,
  type ChangeFormat, type ChangeTone, type Better, type TicketDetail,
} from '@/lib/report-xlsx-format'

const ratio = (pct: number | null): number | null => (pct == null ? null : Math.round(pct * 10) / 1000)

const toneColor = (t: ChangeTone | null | undefined) => (t === 'good' ? C.good : t === 'bad' ? C.bad : C.ink)

function summarySheet(
  wb: ExcelJS.Workbook, report: ReportRow, snapshot: ReportSnapshot | null, now: Date,
): void {
  const ws = newSheet(wb, 'Summary', false)
  ws.getColumn(1).width = 26
  const isFinal = report.status === 'FINAL'
  const frozenAt = report.finalizedAt ?? (snapshot?.generatedAt ? new Date(snapshot.generatedAt) : null)

  ws.getCell(1, 1).value = report.title
  ws.getCell(1, 1).font = font({ bold: true, size: 16 })
  ws.getRow(1).height = 26
  const meta: [string, string][] = [
    ['Period', formatRangeText(report.fromDay, report.toDay)],
    ['Compared with', report.prevFromDay && report.prevToDay ? formatRangeText(report.prevFromDay, report.prevToDay) : 'No comparison'],
    ['Status', isFinal ? `Final — frozen on ${frozenAt ? formatNumericDate(frozenAt) : 'finalisation'}` : 'Draft — figures recalculated on export'],
    ['Author', report.author.name],
    ['Exported at', formatNumericDateTime(now)],
  ]
  meta.forEach(([k, v], i) => {
    const r = 3 + i
    const label = ws.getCell(r, 1)
    label.value = k
    label.font = font({ bold: true })
    label.fill = fill(C.surface200)
    label.border = border
    const val = ws.getCell(r, 2)
    val.value = v
    val.font = font()
    val.border = border
    ws.mergeCells(r, 2, r, 4)
  })

  if (!snapshot) { note(ws, 10, 'No figures are stored for this report.'); return }

  const { current, previous } = snapshot
  const figs: { label: string; cur: number | null; prev: number | null; format: ChangeFormat; better: Better }[] = [
    { label: 'Received', cur: current.received.count, prev: previous?.received.count ?? null, format: 'count', better: 'neutral' },
    { label: 'Solved', cur: current.solved.count, prev: previous?.solved.count ?? null, format: 'count', better: 'up' },
    { label: 'Completion rate', cur: current.completionPct, prev: previous?.completionPct ?? null, format: 'percent', better: 'up' },
    { label: 'Average resolution time (business days)', cur: current.resolution.avg, prev: previous?.resolution.avg ?? null, format: 'days', better: 'down' },
  ]
  const fmtOf = (f: ChangeFormat) => (f === 'count' ? INT_FMT : f === 'percent' ? PCT_FMT : DEC_FMT)
  const val = (f: ChangeFormat, n: number | null) => (n === null ? null : f === 'percent' ? ratio(n) : n)
  const cols: Col[] = [
    { header: 'Figure', width: 26 }, { header: 'This period', width: 16, align: 'right' },
    { header: 'Previous period', width: 16, align: 'right' }, { header: 'Change', width: 22, align: 'right' },
  ]
  const start = 10
  const last = addTable(ws, start, cols, figs.map(f => [
    f.label, val(f.format, f.cur), val(f.format, f.prev), compareFigure(f.cur, f.prev, f.format, f.better)?.text ?? null,
  ]), { freeze: false, filter: false })
  figs.forEach((f, i) => {
    const r = start + 1 + i
    ws.getCell(r, 2).numFmt = fmtOf(f.format)
    ws.getCell(r, 3).numFmt = fmtOf(f.format)
    const ch = compareFigure(f.cur, f.prev, f.format, f.better)
    ws.getCell(r, 4).font = font({ bold: !!ch && ch.tone !== 'neutral', color: { argb: toneColor(ch?.tone) } })
  })
  ws.getColumn(1).width = 38

  const r = current.resolution
  const hist = snapshot.historyStart ? formatNumericDate(new Date(snapshot.historyStart)) : null
  const caption = [
    r.excluded > 0 && hist ? `${r.excluded} received before ${hist} not counted` : null,
    r.outliers > 0 ? `${r.outliers} outlier${r.outliers === 1 ? '' : 's'} left out` : null,
  ].filter(Boolean).join(' · ')
  if (caption) note(ws, last + 1, `Average resolution time: ${caption}`)
  note(ws, last + (caption ? 2 : 1), 'Change: green-teal is better, red is worse. Completion rate changes are in percentage points (pp).')
}

function weeksSheet(wb: ExcelJS.Workbook, report: ReportRow, snapshot: ReportSnapshot): void {
  const ws = newSheet(wb, 'Weeks')
  const rows = snapshot.weeks.map((w): Cell[] => [
    w.week.id, ymdDate(w.week.monday), ymdDate(w.week.friday),
    w.week.friday >= report.fromDay && w.week.monday <= report.toDay ? 'Yes' : 'No',
    w.received.count, w.solved.count, ratio(w.completionPct), w.avgResolution.avg,
    w.backlog.count,
    w.partial ? 'So far: the week is still running' : null,
  ])
  addTable(ws, 1, [
    { header: 'Week', width: 11 }, { header: 'Monday', width: 12, fmt: DATE_FMT }, { header: 'Friday', width: 12, fmt: DATE_FMT },
    { header: 'In report period', width: 11, align: 'center' }, { header: 'Received', width: 11, fmt: INT_FMT },
    { header: 'Solved', width: 10, fmt: INT_FMT }, { header: 'Completion %', width: 13, fmt: PCT_FMT },
    { header: 'Avg resolution (days)', width: 13, fmt: DEC_FMT }, { header: 'Backlog at cut-off', width: 12, fmt: INT_FMT },
    { header: 'Note', width: 32 },
  ], rows)
}

/** One row per category of every custom chart block, in report order. */
function customChartsSheet(wb: ExcelJS.Workbook, report: ReportRow, snapshot: ReportSnapshot): void {
  const rows: Cell[][] = []
  for (const b of storedBlocks(report.blocks, report.bodyHtml)) {
    const result = b.type === 'chart' ? snapshot.charts?.[b.id] : undefined
    if (b.type !== 'chart' || !result) continue
    const title = b.title || defaultChartTitle(b.chart)
    const unit = CHART_MEASURE_INFO[b.chart.measure].unit
    const filters = chartFilterText(b.chart)
    result.labels.forEach((label, i) => {
      if (result.series && result.matrix) {
        result.series.forEach((s, si) => rows.push([title, filters, label, s.label, result.matrix![si][i], unit]))
      } else {
        rows.push([title, filters, label, null, result.values[i], unit])
      }
    })
  }
  if (!rows.length) return
  const ws = newSheet(wb, 'Custom charts')
  addTable(ws, 1, [
    { header: 'Chart', width: 40 }, { header: 'Filters', width: 36 }, { header: 'Category', width: 30 },
    { header: 'Series', width: 24 }, { header: 'Value', width: 12, fmt: DEC_FMT }, { header: 'Unit', width: 10 },
  ], rows)
}

function splitSheet(wb: ExcelJS.Workbook, snapshot: ReportSnapshot): void {
  const ws = newSheet(wb, 'Completion split')
  const { split } = snapshot
  const items = [
    ['Solved', split.solved], ['At L2', split.atL2], ['On hold', split.onHold],
    ['Not started', split.notStarted], ['In progress', split.inProgress],
  ] as const
  const total = items.reduce((n, [, c]) => n + c.count, 0)
  addTable(ws, 1, [
    { header: 'Status at the end of the period', width: 32 }, { header: 'Count', width: 10, fmt: INT_FMT },
    { header: '% of received', width: 15, fmt: PCT_FMT },
  ], items.map(([label, c]): Cell[] => [label, c.count, total ? c.count / total : null]))
}

function ticketsSheet(wb: ExcelJS.Workbook, snapshot: ReportSnapshot, details: Map<string, TicketDetail>): number {
  const ws = newSheet(wb, 'Tickets')
  const rows = buildTicketRows(ticketGroups(snapshot), details, statusLabel)
  addTable(ws, 1, [
    { header: 'Figure', width: 40 }, { header: 'Ticket', width: 14, mono: true }, { header: 'Partner', width: 26 },
    { header: 'Topic', width: 28 }, { header: 'Owner', width: 22 }, { header: 'Status', width: 16 },
    { header: 'Received', width: 12, fmt: DATE_FMT }, { header: 'Solved', width: 12, fmt: DATE_FMT },
  ], rows.map((r): Cell[] => [r.figure, r.ticket, r.partner, r.topic, r.owner, r.status, ymdDate(r.received), ymdDate(r.solved)]))
  return rows.length
}

function notesSheet(wb: ExcelJS.Workbook, bodyHtml: string): void {
  const ws = newSheet(wb, 'Notes', false)
  ws.getColumn(1).width = 110
  const head = ws.getCell(1, 1)
  head.value = 'Team lead notes'
  head.font = font({ bold: true, color: { argb: C.onTileTeal } })
  head.fill = fill(C.tileTeal)
  head.border = border
  const blocks = htmlToBlocks(bodyHtml)
  if (!blocks.length) { note(ws, 2, 'No notes were written for this report.'); return }
  blocks.forEach((b, i) => {
    const cell = ws.getCell(2 + i, 1)
    cell.value = b.text
    cell.font = font({ bold: b.kind === 'heading', size: b.kind === 'heading' ? 12 : 11, color: { argb: b.kind === 'heading' ? C.good : C.ink } })
    cell.alignment = { vertical: 'top', wrapText: true }
  })
  ws.views = [{ state: 'frozen', ySplit: 1, showGridLines: false }]
}

const DEFINITION_IDS: MetricId[] = ['received', 'solved', 'completionRate', 'resolutionTime', 'completionSplit', 'backlog', 'week']

async function definitionsSheet(wb: ExcelJS.Workbook): Promise<void> {
  const ws = newSheet(wb, 'Definitions')
  const settings = await getDashboardSettings()
  addTable(ws, 1, [{ header: 'Figure', width: 34 }, { header: 'Definition', width: 100 }],
    DEFINITION_IDS.map((id): Cell[] => { const d = metricDefinition(id, settings); return [d.title, d.text] }))
}

type ReportRow = NonNullable<Awaited<ReturnType<typeof loadReport>>>

function loadReport(id: string) {
  return prisma.report.findUnique({ where: { id }, include: { author: { select: { name: true } } } })
}

async function loadDetails(ids: string[]): Promise<Map<string, TicketDetail>> {
  const map = new Map<string, TicketDetail>()
  if (!ids.length) return map
  const tickets = await prisma.ticket.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true, receivedAt: true, createdAt: true,
      solvedAt: true, actualEnd: true, engineer: { select: { name: true } },
    },
  })
  for (const t of tickets) {
    const solved = t.solvedAt ?? t.actualEnd
    map.set(t.id, {
      ticketNumber: t.ticketNumber, partner: t.designPartner, topic: t.issueTopic, owner: t.engineer.name, status: t.status,
      received: brusselsYmd(t.receivedAt ?? t.createdAt), solved: solved ? brusselsYmd(solved) : null,
    })
  }
  return map
}

/** The report as a styled .xlsx. Throws 'Report not found' for an unknown id (the route checks first). */
export async function buildReportXlsx(reportId: string, now: Date = new Date()): Promise<{ buffer: Buffer; filename: string }> {
  const report = await loadReport(reportId)
  if (!report) throw new Error('Report not found')
  const isDraft = report.status !== 'FINAL'
  const snapshot: ReportSnapshot | null = isDraft ? await buildReportSnapshot(report, now) : readSnapshot(report.figures)

  const wb = new ExcelJS.Workbook()
  wb.creator = 'TicketFlow'
  wb.created = now
  summarySheet(wb, report, snapshot, now)
  if (snapshot) {
    weeksSheet(wb, report, snapshot)
    splitSheet(wb, snapshot)
    customChartsSheet(wb, report, snapshot)
    ticketsSheet(wb, snapshot, await loadDetails(allTicketIds(snapshot)))
  }
  notesSheet(wb, report.bodyHtml)
  await definitionsSheet(wb)

  const buffer = Buffer.from(await wb.xlsx.writeBuffer())
  return { buffer, filename: reportXlsxFilename(report.fromDay, report.toDay, isDraft) }
}

