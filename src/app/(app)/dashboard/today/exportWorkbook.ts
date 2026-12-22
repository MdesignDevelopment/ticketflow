import * as XLSX from 'xlsx'
import { RULES } from '@/lib/dashboard-rules'
import { formatNumericDate, formatNumericDateTime } from '@/lib/business-days'
import { onHoldReasonLabel } from '@/lib/on-hold-reasons'
import { TODAY_SECTIONS, NO_TOPIC, type TodayExportFilters, type TodaySection } from '@/lib/export-filters'
import { resolveTimeFrame, describeTimeFrame, inDayRange } from '@/lib/time-frames'
import type { TodayData, LoadLevel, TicketRef } from './types'

type Cell = string | number
const LOAD_LABEL: Record<LoadLevel, string> = { high: 'High load', normal: 'Normal', available: 'Lowest load' }

const date = (iso: string | null) => (iso ? formatNumericDate(new Date(iso)) : '')

function sheet(header: string[], rows: Cell[][], widths: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows])
  ws['!cols'] = widths.map(wch => ({ wch }))
  return ws
}

/** True when a row filter or a section subset narrows the export (scope excluded). */
export function isTodayExportFiltered(f: TodayExportFilters): boolean {
  return f.frame !== 'all' || f.sections.length > 0 || f.partners.length > 0 || f.engineerIds.length > 0
    || f.topics.length > 0 || f.reasons.length > 0 || f.jiraMissing
}

/** Builds the "Actions required" workbook from already-loaded Today data (pure, no I/O). */
export function buildTodayWorkbook(data: TodayData, filters: TodayExportFilters): XLSX.WorkBook {
  const f = filters
  // Same instant as the data, so the preset day matches what the lists were computed for.
  const range = resolveTimeFrame(f.frame, new Date(data.generatedAt), { from: f.from, to: f.to })
  const inFrame = (r: TicketRef) => inDayRange(r.startDate, range)
  const topicMatch = (topic: string | null) => {
    if (!f.topics.length) return true
    const t = (topic ?? '').trim()
    if (!t) return f.topics.includes(NO_TOPIC)
    return f.topics.some(x => x !== NO_TOPIC && t.includes(x))
  }
  const refOk = (r: TicketRef) =>
    (!f.partners.length || f.partners.includes(r.partner))
    && (!f.engineerIds.length || f.engineerIds.includes(r.ownerId))
    && topicMatch(r.topic)
    && inFrame(r)
  const reasonOk = (r: string | null) => !f.reasons.length || f.reasons.includes(r ?? 'NOT_SET')

  const holdReasonById = new Map(data.onHold.map(t => [t.id, t.holdReason]))
  const oldRows = data.oldTickets.filter(refOk)
  const onHoldRows = data.onHold.filter(t => refOk(t) && reasonOk(t.holdReason))
  const reminderRows = data.reminders.filter(t => refOk(t) && reasonOk(holdReasonById.get(t.id) ?? null))
  const backRows = data.backFromL2.filter(refOk)
  const closingRows = data.closingToday.filter(refOk)
  const l2Rows = data.l2.tickets.filter(t => refOk(t) && (!f.jiraMissing || t.jiraUrl === null))
  const workloadRows = data.workload.filter(w => !f.engineerIds.length || f.engineerIds.includes(w.id))

  const k = data.kpis
  const summary: Cell[][] = [
    ['Generated', formatNumericDateTime(new Date(data.generatedAt))],
    ['Scope', data.scope === 'mine' ? 'My tickets' : 'Team'],
    ['Not yet started', k.notStarted],
    ['On hold', k.onHold],
    ['With L2', k.l2Open],
    [`L2 net growth (last ${RULES.l2FlowWeeks} weeks)`, k.l2NetGrowth],
    [`Older than ${RULES.oldTicketDays} days`, k.olderThan],
    ['Urgent waiting', k.urgentWaiting],
    ['Reminders due', k.remindersDue],
    ['Back from L2', k.backFromL2],
    [],
    ['Alerts', ''],
    ...data.alerts.map((a): Cell[] => [a.title, a.detail]),
  ]

  // Filters block (KPIs above still describe the whole scope).
  const names = new Map<string, string>()
  for (const w of data.workload) names.set(w.id, w.name)
  const allRefs: TicketRef[] = [
    ...data.oldTickets, ...data.onHold, ...data.reminders, ...data.backFromL2, ...data.closingToday, ...data.l2.tickets,
  ]
  for (const r of allRefs) if (!names.has(r.ownerId)) names.set(r.ownerId, r.owner)
  const lines: Cell[][] = []
  if (f.frame !== 'all') lines.push(['Time frame', describeTimeFrame(f.frame, range)])
  if (f.partners.length) lines.push(['Partners', f.partners.join(', ')])
  if (f.engineerIds.length) lines.push(['Engineers', f.engineerIds.map(id => names.get(id) ?? id).join(', ')])
  if (f.topics.length) lines.push(['Topics', f.topics.map(t => (t === NO_TOPIC ? 'No topic' : t)).join(', ')])
  if (f.reasons.length) lines.push(['On-hold reasons', f.reasons.map(r => onHoldReasonLabel(r === 'NOT_SET' ? null : r)).join(', ')])
  if (f.jiraMissing) lines.push(['L2', 'Only L2 tickets missing a Jira link'])
  const labelOf = (id: TodaySection) => TODAY_SECTIONS.find(s => s.id === id)!.label
  const included = TODAY_SECTIONS.filter(s => !f.sections.length || f.sections.includes(s.id)).map(s => s.id)
  summary.push([], ['Filters', lines.length ? '' : 'none (all data)'], ...lines)
  summary.push(['Sheets', f.sections.length ? included.map(labelOf).join(', ') : 'all'])

  const wb = XLSX.utils.book_new()
  const add = (id: TodaySection, name: string, ws: XLSX.WorkSheet) => {
    if (included.includes(id)) XLSX.utils.book_append_sheet(wb, ws, name)
  }

  add('summary', 'Summary', sheet(['Figure', 'Value'], summary, [38, 60]))
  add('old', 'Old tickets', sheet(
    ['Ticket', 'Partner', 'Topic', 'Owner', 'Status', 'Age (business days)'],
    oldRows.map(t => [t.ticketNumber, t.partner, t.topic ?? '', t.owner, t.status, t.ageDays]),
    [14, 22, 30, 18, 18, 20],
  ))
  add('onHold', 'On hold', sheet(
    ['Ticket', 'Partner', 'Status', 'Reason', 'Note', 'Topic', 'On hold since', 'Days on hold', 'Next action', 'Last reminder', 'Owner'],
    onHoldRows.map(t => [
      t.ticketNumber, t.partner, 'On hold', onHoldReasonLabel(t.holdReason), t.note ?? '', t.topic ?? '',
      date(t.since), t.waitingDays, t.nextAction, date(t.lastReminderAt), t.owner,
    ]),
    [14, 22, 10, 24, 50, 30, 14, 12, 28, 14, 18],
  ))
  add('reminders', 'Reminders due', sheet(
    ['Ticket', 'Partner', 'Days waiting', 'Last reminder', 'Owner'],
    reminderRows.map(t => [t.ticketNumber, t.partner, t.waitingDays, date(t.lastReminderAt), t.owner]),
    [14, 22, 14, 14, 18],
  ))
  add('backFromL2', 'Back from L2', sheet(
    ['Ticket', 'Partner', 'Owner', 'Returned on', 'Status'],
    backRows.map(t => [t.ticketNumber, t.partner, t.owner, date(t.returnedAt), t.status]),
    [14, 22, 18, 14, 18],
  ))
  add('closing', 'Closing today', sheet(
    ['Ticket', 'Partner', 'Owner', 'Solved on'],
    closingRows.map(t => [t.ticketNumber, t.partner, t.owner, date(t.solvedAt)]),
    [14, 22, 18, 14],
  ))
  add('l2', 'L2 escalations', sheet(
    ['Ticket', 'Partner', 'Topic', 'Jira link', 'With L2 since', 'Days with L2', 'Owner'],
    l2Rows.map(t => [
      t.ticketNumber, t.partner, t.topic ?? '', t.jiraUrl ?? 'Missing', date(t.since), t.waitingDays, t.owner,
    ]),
    [14, 22, 30, 50, 14, 12, 18],
  ))
  add('workload', 'Workload', sheet(
    ['Engineer', 'Open tickets', 'Load'],
    workloadRows.map(w => [w.name, w.open, LOAD_LABEL[w.level]]),
    [24, 14, 14],
  ))
  return wb
}
