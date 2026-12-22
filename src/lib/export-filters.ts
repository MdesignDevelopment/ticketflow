import type { Prisma } from '@prisma/client'
import { isTimeFrame, isYmd, type DayRange, type TimeFrame } from '@/lib/time-frames'

/**
 * Export filters for the dashboard's Export dialog. One definition shared by the dialog (client),
 * the URL it builds, and the export routes (server). Every filter is optional: an empty list or a
 * missing value means "no restriction", so an export with no filters downloads everything.
 *
 * URL encoding: repeated params for lists (`?partner=ZTE&partner=BYON`), yyyy-mm-dd for dates,
 * `1` for booleans. Unknown values are ignored.
 */

/** Sheets of the Today workbook, in workbook order. */
export const TODAY_SECTIONS = [
  { id: 'summary', label: 'Summary and alerts' },
  { id: 'old', label: 'Old tickets' },
  { id: 'onHold', label: 'On hold' },
  { id: 'reminders', label: 'Reminders due' },
  { id: 'backFromL2', label: 'Back from L2' },
  { id: 'closing', label: 'Closing today' },
  { id: 'l2', label: 'L2 escalations' },
  { id: 'workload', label: 'Workload' },
] as const
export type TodaySection = (typeof TODAY_SECTIONS)[number]['id']

/** Filters of the Today export (Excel workbook of today's lists). */
export interface TodayExportFilters {
  scope: 'team' | 'mine'
  /** Keep only tickets whose startDate falls in this time frame (resolved on the server with `resolveTimeFrame`). 'all' = no restriction. Applies to every ticket sheet (not Summary / Workload). */
  frame: TimeFrame
  /** Custom range (frame 'custom' only), yyyy-mm-dd inclusive; null = open-ended. */
  from: string | null
  to: string | null
  /** Sheets to include; empty = all. */
  sections: TodaySection[]
  /** designPartner values; empty = all. Applies to every ticket sheet (not Summary / Workload). */
  partners: string[]
  /** Owner engineer user ids; empty = all. Applies to every ticket sheet. */
  engineerIds: string[]
  /** issueTopic values; "__none__" = tickets without a topic; empty = all. */
  topics: string[]
  /** On-hold reasons (OnHoldReason values, or "NOT_SET"); empty = all. Applies to the On hold / Reminders sheets. */
  reasons: string[]
  /** L2 sheet: only tickets whose description has no Jira link. */
  jiraMissing: boolean
}

/** Filters of the Trends exports (Excel ticket list and PDF report). */
export interface TrendsExportFilters {
  format: 'xlsx' | 'pdf'
  /** Time frame on ticket startDate; 'all' = no restriction. Resolve with `resolveTimeFrame` before querying. */
  frame: TimeFrame
  /** Custom range (frame 'custom' only), yyyy-mm-dd inclusive; null = open-ended. */
  from: string | null
  to: string | null
  partners: string[]
  subcontractors: string[]
  engineerIds: string[]
  /** TicketStatus values. */
  statuses: string[]
  /** Issue topics; a ticket matches if its (comma-joined) issueTopic contains one; "__none__" = no topic. */
  topics: string[]
}

export const NO_TOPIC = '__none__'

export const EMPTY_TODAY_FILTERS: TodayExportFilters = {
  scope: 'team', frame: 'all', from: null, to: null, sections: [], partners: [], engineerIds: [], topics: [], reasons: [], jiraMissing: false,
}
export const EMPTY_TRENDS_FILTERS: TrendsExportFilters = {
  format: 'xlsx', frame: 'all', from: null, to: null, partners: [], subcontractors: [], engineerIds: [], statuses: [], topics: [],
}

/** Options the dialog offers, from GET /api/dashboard/export/options. */
export interface ExportOptions {
  partners: string[]
  subcontractors: string[]
  engineers: { id: string; name: string }[]
  /** Issue topic names (IssueTopic table, sorted); the dialog adds a "No topic" option for NO_TOPIC. */
  topics: string[]
}

// ─── URL encoding ────────────────────────────────────────────────────────────

/** frame + custom range → URL params (custom dates only for frame 'custom'). */
function setFrame(sp: URLSearchParams, f: { frame: TimeFrame; from: string | null; to: string | null }) {
  if (f.frame === 'all') return
  sp.set('frame', f.frame)
  if (f.frame === 'custom') {
    if (f.from) sp.set('from', f.from)
    if (f.to) sp.set('to', f.to)
  }
}
/** URL params → frame + custom range. Dates without a frame are read as a custom range. */
function getFrame(sp: URLSearchParams): { frame: TimeFrame; from: string | null; to: string | null } {
  const raw = sp.get('frame')
  const from = sp.get('from'), to = sp.get('to')
  const custom = { from: isYmd(from) ? from : null, to: isYmd(to) ? to : null }
  const frame: TimeFrame = isTimeFrame(raw) ? raw : (custom.from || custom.to ? 'custom' : 'all')
  return frame === 'custom' ? { frame, ...custom } : { frame, from: null, to: null }
}
const list = (sp: URLSearchParams, key: string) => sp.getAll(key).map(v => v.trim()).filter(Boolean)

export function todayFiltersToQuery(f: TodayExportFilters): string {
  const sp = new URLSearchParams()
  sp.set('scope', f.scope)
  setFrame(sp, f)
  f.sections.forEach(v => sp.append('section', v))
  f.partners.forEach(v => sp.append('partner', v))
  f.engineerIds.forEach(v => sp.append('engineer', v))
  f.topics.forEach(v => sp.append('topic', v))
  f.reasons.forEach(v => sp.append('reason', v))
  if (f.jiraMissing) sp.set('jiraMissing', '1')
  return sp.toString()
}

export function parseTodayFilters(sp: URLSearchParams): TodayExportFilters {
  const ids = TODAY_SECTIONS.map(s => s.id) as string[]
  return {
    scope: sp.get('scope') === 'mine' ? 'mine' : 'team',
    ...getFrame(sp),
    sections: list(sp, 'section').filter(v => ids.includes(v)) as TodaySection[],
    partners: list(sp, 'partner'),
    engineerIds: list(sp, 'engineer'),
    topics: list(sp, 'topic'),
    reasons: list(sp, 'reason'),
    jiraMissing: sp.get('jiraMissing') === '1',
  }
}

export function trendsFiltersToQuery(f: TrendsExportFilters): string {
  const sp = new URLSearchParams()
  setFrame(sp, f)
  f.partners.forEach(v => sp.append('partner', v))
  f.subcontractors.forEach(v => sp.append('subcontractor', v))
  f.engineerIds.forEach(v => sp.append('engineer', v))
  f.statuses.forEach(v => sp.append('status', v))
  f.topics.forEach(v => sp.append('topic', v))
  return sp.toString()
}

export function parseTrendsFilters(sp: URLSearchParams): Omit<TrendsExportFilters, 'format'> {
  return {
    ...getFrame(sp),
    partners: list(sp, 'partner'),
    subcontractors: list(sp, 'subcontractor'),
    engineerIds: list(sp, 'engineer'),
    statuses: list(sp, 'status'),
    topics: list(sp, 'topic'),
  }
}

/** How many filters are set (sections and scope excluded): for "3 filters applied". */
export function countTodayFilters(f: TodayExportFilters): number {
  return [f.partners, f.engineerIds, f.topics, f.reasons].filter(l => l.length > 0).length + (f.jiraMissing ? 1 : 0)
    + (f.frame !== 'all' ? 1 : 0)
}
export function countTrendsFilters(f: TrendsExportFilters): number {
  return [f.partners, f.subcontractors, f.engineerIds, f.statuses, f.topics].filter(l => l.length > 0).length
    + (f.frame !== 'all' ? 1 : 0)
}

// ─── Server: Prisma where for the Trends exports ─────────────────────────────

/**
 * A Ticket where-input for the Trends filters (`range` = `resolveTimeFrame(f.frame, now, f)`), to AND with each query's own conditions
 * (`{ AND: [existingWhere, trendsTicketWhere(f)] }`). startDate is stored as a UTC-midnight date,
 * so the range runs from 00:00Z of `from` to the end of `to` (inclusive).
 */
export function trendsTicketWhere(f: Omit<TrendsExportFilters, 'format'>, range: DayRange): Prisma.TicketWhereInput {
  const and: Prisma.TicketWhereInput[] = []
  if (range.from || range.to) {
    and.push({
      startDate: {
        ...(range.from ? { gte: new Date(`${range.from}T00:00:00.000Z`) } : {}),
        ...(range.to ? { lte: new Date(`${range.to}T23:59:59.999Z`) } : {}),
      },
    })
  }
  if (f.partners.length) and.push({ designPartner: { in: f.partners } })
  if (f.subcontractors.length) and.push({ subcontractor: { in: f.subcontractors } })
  if (f.engineerIds.length) and.push({ engineerId: { in: f.engineerIds } })
  if (f.statuses.length) and.push({ status: { in: f.statuses as Prisma.EnumTicketStatusFilter['in'] } })
  if (f.topics.length) {
    const named = f.topics.filter(t => t !== NO_TOPIC)
    const none = f.topics.includes(NO_TOPIC)
    and.push({
      OR: [
        // issueTopic can hold several topics joined by ", ", so match each chosen topic as a part.
        ...named.map(t => ({ issueTopic: { contains: t } })),
        ...(none ? [{ issueTopic: null }, { issueTopic: '' }] : []),
      ],
    })
  }
  return and.length ? { AND: and } : {}
}
