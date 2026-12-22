import ExcelJS from 'exceljs'
import { prisma } from '@/lib/prisma'
import { brusselsYmd, resolveTimeFrame, describeTimeFrame } from '@/lib/time-frames'
import { formatNumericDateTime } from '@/lib/business-days'
import { trendsTicketWhere, NO_TOPIC, type TrendsExportFilters } from '@/lib/export-filters'
import { TICKET_STATUS, URGENCY, statusLabel, urgencyLabel } from '@/components/ui/TicketPills'
import { XC, addTable, newSheet, note, summaryHead, xfill, xfont, ymdDate, DATE_FMT, type XCol } from '@/lib/xlsx-ds'

// The words the ticket page uses for these fields (src/app/(app)/tickets/[id]/page.tsx).
const CATEGORY: Record<string, string> = { CATEGORY_1: 'Category 1', CATEGORY_2: 'Category 2', CATEGORY_3: 'Category 3' }
const ISSUE_TYPE: Record<string, string> = { MARLIN_ISSUE: 'Marlin', COMSOF_ISSUE: 'Comsof' }
const SELF_SERVICE: Record<string, string> = {
  YES: 'Partner can solve it alone', PARTIALLY: 'Partner can partly solve it', NO: "Partner can't solve it alone", UNKNOWN: 'Not known',
}
const LIBRARY: Record<string, string> = {
  ALREADY_EXISTS: 'A page exists', CREATED: 'Page written', WILL_CREATE: 'Page to write', NOT_NEEDED: 'No page needed', UNKNOWN: 'Not known',
}

/** StatusPill tones as cell colours: text on its subtle ground, like the pills on screen. */
const TONE: Record<string, { fg: string; bg: string }> = {
  neutral: { fg: XC.inkMuted, bg: XC.surface200 },
  info: { fg: XC.brandStrong, bg: XC.tealSubtle },
  success: { fg: XC.good, bg: XC.tealSubtle },
  warning: { fg: XC.partly, bg: XC.partlySubtle },
  danger: { fg: XC.bad, bg: XC.badSubtle },
}

const COLS: XCol[] = [
  { header: 'Ticket', width: 14, mono: true },
  { header: 'Started', width: 12, fmt: DATE_FMT },
  { header: 'Solved', width: 12, fmt: DATE_FMT },
  { header: 'Owner', width: 18 },
  { header: 'Co-engineers', width: 24 },
  { header: 'Solved by', width: 18 },
  { header: 'Partner', width: 18 },
  { header: 'Subcontractor', width: 18 },
  { header: 'Category', width: 12 },
  { header: 'Product', width: 10 },
  { header: 'Urgency', width: 13 },
  { header: 'Status', width: 16 },
  { header: 'POP zone', width: 14 },
  { header: 'Issue topic', width: 30 },
  { header: 'Solution topic', width: 30 },
  { header: 'Description', width: 60 },
  { header: 'Resolved', width: 10, align: 'center' },
  { header: 'Self-service', width: 26 },
  { header: 'Doc page', width: 16 },
  { header: 'Outlier', width: 9, align: 'center' },
  { header: 'Escalated', width: 10, align: 'center' },
]
const STATUS_COL = 12
const URGENCY_COL = 11

/**
 * The Trends "Excel: ticket list" export (server only): a Summary sheet (what the file holds, the filters) and a
 * Tickets sheet, one row per ticket, styled with the M.Design tokens and fonts (src/lib/xlsx-ds.ts).
 */
export async function buildTicketsXlsx(
  f: Omit<TrendsExportFilters, 'format'>, exportedBy: string, now: Date = new Date(),
): Promise<{ buffer: Buffer; filename: string }> {
  const range = resolveTimeFrame(f.frame, now, { from: f.from, to: f.to })
  const [tickets, engineers] = await Promise.all([
    prisma.ticket.findMany({
      where: { AND: [{ isValidTicket: true, archivedAt: null }, trendsTicketWhere(f, range)] },
      include: {
        engineer: { select: { name: true } },
        coEngineers: { select: { name: true }, orderBy: { name: 'asc' } },
        solvedBy: { select: { name: true } },
      },
      orderBy: { startDate: 'desc' },
    }),
    f.engineerIds.length ? prisma.user.findMany({ where: { id: { in: f.engineerIds } }, select: { id: true, name: true } }) : Promise.resolve([]),
  ])

  const wb = new ExcelJS.Workbook()
  wb.creator = 'TicketFlow'
  wb.created = now

  // ─── Summary: what this file holds ───
  const nameOf = (id: string) => engineers.find(u => u.id === id)?.name ?? id
  const filters: [string, string][] = []
  if (f.frame !== 'all') filters.push(['Time frame', describeTimeFrame(f.frame, range)])
  if (f.partners.length) filters.push(['Partners', f.partners.join(', ')])
  if (f.subcontractors.length) filters.push(['Subcontractors', f.subcontractors.join(', ')])
  if (f.engineerIds.length) filters.push(['Engineers', f.engineerIds.map(nameOf).join(', ')])
  if (f.statuses.length) filters.push(['Statuses', f.statuses.map(statusLabel).join(', ')])
  if (f.topics.length) filters.push(['Topics', f.topics.map(t => (t === NO_TOPIC ? 'No topic' : t)).join(', ')])
  const summary = newSheet(wb, 'Summary', false)
  summary.getColumn(2).width = 70
  const next = summaryHead(summary, 'Ticket export', [
    ['Exported at', `${formatNumericDateTime(now)} (Brussels)`],
    ['Exported by', exportedBy],
    ['Tickets', String(tickets.length)],
    ...(filters.length ? filters : [['Filters', 'None: every valid, not archived ticket'] as [string, string]]),
  ], 1)
  note(summary, next, 'One row per ticket on the Tickets sheet, newest first. Dates are Brussels days.')

  // ─── Tickets ───
  const ws = newSheet(wb, 'Tickets')
  const resolved = (s: string) => s === 'DONE' || s === 'DONE_BY_L2'
  addTable(ws, 1, COLS, tickets.map(t => [
    t.ticketNumber,
    ymdDate(brusselsYmd(t.startDate)),
    t.actualEnd ? ymdDate(brusselsYmd(t.actualEnd)) : null,
    t.engineer.name,
    t.coEngineers.map(c => c.name).join(', ') || null,
    // Credit: whoever marked it solved; the owner for tickets solved before this was recorded.
    resolved(t.status) ? (t.solvedBy?.name ?? t.engineer.name) : null,
    t.designPartner,
    t.subcontractor || null,
    CATEGORY[t.category] ?? t.category,
    ISSUE_TYPE[t.issueType] ?? t.issueType,
    urgencyLabel(t.urgency),
    statusLabel(t.status),
    t.popZone || null,
    t.issueTopic || null,
    t.solutionTopic || null,
    t.description || null,
    resolved(t.status) ? 'Yes' : 'No',
    SELF_SERVICE[t.canUserSolve] ?? t.canUserSolve,
    LIBRARY[t.documentationStatus] ?? t.documentationStatus,
    t.isOutlier ? 'Yes' : 'No',
    t.status === 'ESCALATED_TO_L2' ? 'Yes' : 'No',
  ]))
  // Status and urgency read like the pills on screen: the word on its tone's ground.
  tickets.forEach((t, i) => {
    const row = ws.getRow(2 + i)
    for (const [col, tone] of [[STATUS_COL, TICKET_STATUS[t.status]?.tone], [URGENCY_COL, URGENCY[t.urgency]?.tone]] as const) {
      const c = TONE[tone ?? 'neutral']
      const cell = row.getCell(col)
      cell.fill = xfill(c.bg)
      cell.font = xfont({ bold: true, color: { argb: c.fg } })
    }
  })
  if (tickets.length === 0) note(ws, 2, 'No tickets match these filters.')

  const buffer = Buffer.from(await wb.xlsx.writeBuffer())
  const day = now.toISOString().slice(0, 10)
  return { buffer, filename: `TicketFlow-tickets-${day}${filters.length ? '-filtered' : ''}.xlsx` }
}
