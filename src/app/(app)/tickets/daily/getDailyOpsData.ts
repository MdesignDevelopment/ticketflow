import { prisma } from '@/lib/prisma'
import { businessDaysBetween, effectiveStart } from '@/lib/be-calendar'
import { brusselsYmd } from '@/lib/time-frames'
import { reopenWindowEnd, SOLVED_STATUSES } from '@/lib/reopen-window'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { awaySoon, awayToday } from '@/lib/availability.server'
import { awayLabel, upcomingLabel } from '@/lib/availability'
import type {
  AgingBucket, AgingSection, AgingTicket, ClosingSection, DailyOpsData, DailyOpsSettings, NotStartedSection,
  NotStartedTicket, OnHoldByReason, OpenStatus, QueueReason, QueueSection, QueueTicket, RemindersSection, ReturnedSection, TicketRef,
  UrgentSection, UrgentTicket, WorkloadRow, WorkloadSection,
} from './types'
import { OPEN_STATUSES, QUEUE_REASONS } from './types'

export interface RawOpenTicket {
  id: string
  ticketNumber: string
  designPartner: string
  issueTopic: string | null
  status: string
  urgency: string
  receivedAt: Date | null
  createdAt: Date
  engineerId: string
  engineer: { name: string } | null
}

export interface RawUser { id: string; name: string }

/** Business days and (when under one business day) whole hours a ticket has been waiting. */
export function waitingTime(received: Date, now: Date): { waitingDays: number; waitingHours: number } {
  const waitingDays = businessDaysBetween(received, now)
  const ms = now.getTime() - effectiveStart(received).getTime()
  return { waitingDays, waitingHours: Math.max(0, Math.floor(ms / 3_600_000)) }
}

export function shapeNotStarted(tickets: RawOpenTicket[], now: Date): NotStartedSection {
  const rows: Array<NotStartedTicket & { _t: number }> = tickets
    .filter(t => t.status === 'NOT_YET_STARTED')
    .map(t => {
      const received = t.receivedAt ?? t.createdAt
      const topic = t.issueTopic?.trim()
      return {
        id: t.id,
        ticketNumber: t.ticketNumber,
        partner: t.designPartner,
        topic: topic ? topic : null,
        owner: t.engineer?.name ?? '',
        ownerId: t.engineerId,
        urgency: t.urgency,
        receivedAt: received.toISOString(),
        ...waitingTime(received, now),
        _t: received.getTime(),
      }
    })
  rows.sort((a, b) => a._t - b._t || a.ticketNumber.localeCompare(b.ticketNumber))
  return { count: rows.length, tickets: rows.map(r => { const { _t: _omit, ...rest } = r; void _omit; return rest }) }
}

/** `away`: label per engineer away today (leave, project work); `soon`: label per engineer whose next period starts in the coming days. */
export function shapeWorkload(users: RawUser[], tickets: RawOpenTicket[], away: Map<string, string> = new Map(), soon: Map<string, string> = new Map()): WorkloadSection {
  const byUser = new Map<string, WorkloadRow>()
  for (const u of users) byUser.set(u.id, emptyRow(u))
  for (const t of tickets) {
    if (!(OPEN_STATUSES as readonly string[]).includes(t.status)) continue
    let row = byUser.get(t.engineerId)
    if (!row) {
      row = emptyRow({ id: t.engineerId, name: t.engineer?.name ?? '' })
      byUser.set(t.engineerId, row)
    }
    row.open++
    row.byStatus[t.status as OpenStatus]++
    row.ticketIds.push(t.id)
  }
  for (const r of byUser.values()) {
    r.away = away.get(r.id) ?? null
    r.awaySoon = r.away ? null : soon.get(r.id) ?? null
  }
  // Fewest open first: the question is "who has room?". Someone away has none, so they come last.
  const rows = [...byUser.values()].sort((a, b) => Number(!!a.away) - Number(!!b.away) || a.open - b.open || a.name.localeCompare(b.name))
  const avg = teamAverage(rows)
  const highLoadAbove = Math.round(avg * 1.5 * 10) / 10
  for (const r of rows) r.highLoad = rows.length > 1 && r.open > highLoadAbove
  return { rows, teamAverage: avg, highLoadAbove }
}

function emptyRow(u: RawUser): WorkloadRow {
  return {
    id: u.id,
    name: u.name,
    open: 0,
    highLoad: false,
    away: null,
    awaySoon: null,
    byStatus: { NOT_YET_STARTED: 0, IN_PROGRESS: 0, ON_HOLD: 0, REOPENED: 0 },
    ticketIds: [],
  }
}

/** Mean of `open` over the rows, one decimal. 0 for no rows. */
export function teamAverage(rows: Array<{ open: number }>): number {
  if (rows.length === 0) return 0
  return Math.round((rows.reduce((s, r) => s + r.open, 0) / rows.length) * 10) / 10
}

/** Open ticket with the on-hold fields the reminder section needs. */
export interface RawReminderTicket extends RawOpenTicket {
  onHoldAt: Date | null
  onHoldReason: string | null
  lastReminderAt: Date | null
  updatedAt: Date
}

export interface RawStatusRow { ticketId: string; oldValue: string | null; newValue: string | null; createdAt: Date }

export interface RawSolvedTicket {
  id: string
  ticketNumber: string
  designPartner: string
  issueTopic: string | null
  status: string
  solvedAt: Date | null
  actualEnd: Date | null
  engineer: { name: string } | null
}

type RefSource = { id: string; ticketNumber: string; designPartner: string; issueTopic: string | null; engineer: { name: string } | null }

function ref(t: RefSource): TicketRef {
  const topic = t.issueTopic?.trim()
  return { id: t.id, ticketNumber: t.ticketNumber, partner: t.designPartner, topic: topic ? topic : null, owner: t.engineer?.name ?? '' }
}

const receivedOf = (t: { receivedAt: Date | null; createdAt: Date }) => t.receivedAt ?? t.createdAt
const AGING_STATUSES = ['NOT_YET_STARTED', 'IN_PROGRESS', 'REOPENED']
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`

export function agingLabels(low: number, high: number): [string, string, string] {
  const mid = low + 1 >= high ? days(high) : `${low + 1}\u2013${high} days`
  return [`0\u2013${days(low)}`, mid, `More than ${days(high)}`]
}

export function shapeAging(tickets: RawOpenTicket[], now: Date, low: number, high: number): AgingSection {
  const [l0, l1, l2] = agingLabels(low, high)
  const buckets: AgingBucket[] = [
    { key: 'low', label: l0, count: 0, ticketIds: [] },
    { key: 'mid', label: l1, count: 0, ticketIds: [] },
    { key: 'high', label: l2, count: 0, ticketIds: [] },
  ]
  const oldest: Array<AgingTicket & { _t: number }> = []
  const dueTomorrow: string[] = []
  const byDay = Array.from({ length: 7 }, (_, day) => ({ day, notStarted: [] as string[], inProgress: [] as string[] }))
  let total = 0
  for (const t of tickets) {
    if (!AGING_STATUSES.includes(t.status)) continue
    const received = receivedOf(t)
    const age = businessDaysBetween(received, now)
    const b = age <= low ? buckets[0] : age <= high ? buckets[1] : buckets[2]
    b.count++
    b.ticketIds.push(t.id)
    total++
    if (b === buckets[2]) oldest.push({ ...ref(t), status: t.status, ageDays: age, _t: received.getTime() })
    if (age === high) dueTomorrow.push(t.id)
    const cell = byDay[Math.min(age, 6)]
    ;(t.status === 'NOT_YET_STARTED' ? cell.notStarted : cell.inProgress).push(t.id)
  }
  oldest.sort((a, b) => a._t - b._t || a.ticketNumber.localeCompare(b.ticketNumber))
  return {
    buckets, total, dueTomorrow: { count: dueTomorrow.length, ticketIds: dueTomorrow }, byDay,
    oldest: oldest.map(r => { const { _t: _omit, ...rest } = r; void _omit; return rest }), oldestLabel: l2,
  }
}

export function shapeUrgent(tickets: RawOpenTicket[], now: Date): UrgentSection {
  const today = brusselsYmd(now)
  const rows: Array<UrgentTicket & { _t: number }> = tickets
    .filter(t => t.status === 'NOT_YET_STARTED' && t.urgency === 'HIGH')
    .map(t => {
      const received = receivedOf(t)
      return {
        ...ref(t),
        receivedAt: received.toISOString(),
        ...waitingTime(received, now),
        overdue: brusselsYmd(effectiveStart(received)) < today,
        _t: received.getTime(),
      }
    })
  rows.sort((a, b) => a._t - b._t || a.ticketNumber.localeCompare(b.ticketNumber))
  return {
    count: rows.length,
    overdueCount: rows.filter(r => r.overdue).length,
    tickets: rows.map(r => { const { _t: _omit, ...rest } = r; void _omit; return rest }),
  }
}

/** The instant a reminder clock starts: the later of "on hold since" and the last reminder. */
export function reminderClockStart(since: Date, lastReminderAt: Date | null): Date {
  return lastReminderAt && lastReminderAt > since ? lastReminderAt : since
}

/**
 * Tickets waiting for the partner whose reminder is due. `onHoldRows` are status rows with newValue
 * ON_HOLD (any order); the latest per ticket is the fallback for a missing `onHoldAt`.
 */
export function shapeReminders(
  tickets: RawReminderTicket[],
  onHoldRows: RawStatusRow[],
  now: Date,
  reminderAfterDays: number,
): RemindersSection {
  const latest = new Map<string, Date>()
  for (const r of onHoldRows) {
    if (r.newValue !== 'ON_HOLD') continue
    const cur = latest.get(r.ticketId)
    if (!cur || r.createdAt > cur) latest.set(r.ticketId, r.createdAt)
  }
  const rows: Array<{ row: RemindersSection['tickets'][number]; clock: number }> = []
  for (const t of tickets) {
    if (t.status !== 'ON_HOLD' || t.onHoldReason !== 'WAITING_PARTNER') continue
    const since = t.onHoldAt ?? latest.get(t.id) ?? t.updatedAt
    const clock = reminderClockStart(since, t.lastReminderAt)
    const waitingDays = businessDaysBetween(clock, now)
    if (waitingDays < reminderAfterDays) continue
    rows.push({
      clock: clock.getTime(),
      row: {
        ...ref(t),
        onHoldSince: since.toISOString(),
        lastReminderAt: t.lastReminderAt ? t.lastReminderAt.toISOString() : null,
        waitingDays,
      },
    })
  }
  rows.sort((a, b) => a.clock - b.clock || a.row.ticketNumber.localeCompare(b.row.ticketNumber))
  return { count: rows.length, tickets: rows.map(r => r.row) }
}

/**
 * Tickets whose most recent status change was the return from L2 and that are still open.
 * `statusRows` = status history rows of the candidate tickets (any order).
 */
export function shapeReturned(
  tickets: RawOpenTicket[],
  statusRows: RawStatusRow[],
  now: Date,
  unansweredDays: number,
): ReturnedSection {
  const latest = new Map<string, RawStatusRow>()
  for (const r of statusRows) {
    const cur = latest.get(r.ticketId)
    if (!cur || r.createdAt > cur.createdAt) latest.set(r.ticketId, r)
  }
  const rows: Array<{ row: ReturnedSection['tickets'][number]; at: number }> = []
  for (const t of tickets) {
    if (!(OPEN_STATUSES as readonly string[]).includes(t.status)) continue
    const last = latest.get(t.id)
    if (!last || last.oldValue !== 'ESCALATED_TO_L2') continue
    const daysSince = businessDaysBetween(last.createdAt, now)
    rows.push({
      at: last.createdAt.getTime(),
      row: {
        ...ref(t),
        returnedAt: last.createdAt.toISOString(),
        status: t.status,
        daysSince,
        flagged: daysSince > unansweredDays,
      },
    })
  }
  rows.sort((a, b) => a.at - b.at || a.row.ticketNumber.localeCompare(b.row.ticketNumber))
  return { count: rows.length, tickets: rows.map(r => r.row) }
}

export function shapeClosing(tickets: RawSolvedTicket[], now: Date, windowDays: number): ClosingSection {
  const today = brusselsYmd(now)
  const rows: Array<{ row: ClosingSection['tickets'][number]; at: number }> = []
  for (const t of tickets) {
    if (!(SOLVED_STATUSES as readonly string[]).includes(t.status)) continue
    const end = reopenWindowEnd(t, windowDays)
    if (!end || brusselsYmd(end) !== today) continue
    const solved = (t.solvedAt ?? t.actualEnd)!
    rows.push({ at: solved.getTime(), row: { ...ref(t), status: t.status, solvedAt: solved.toISOString() } })
  }
  rows.sort((a, b) => a.at - b.at || a.row.ticketNumber.localeCompare(b.row.ticketNumber))
  return { count: rows.length, tickets: rows.map(r => r.row) }
}

/** On-hold tickets by reason (non-zero only, biggest first), with the longest wait in business days. */
export function shapeOnHold(tickets: RawReminderTicket[], now: Date): OnHoldByReason {
  type Row = OnHoldByReason['byReason'][number]['tickets'][number]
  const groups = new Map<string, { ids: string[]; longest: number; rows: Row[] }>()
  for (const t of tickets) {
    if (t.status !== 'ON_HOLD') continue
    const key = t.onHoldReason ?? 'NOT_SET'
    const g = groups.get(key) ?? { ids: [], longest: 0, rows: [] }
    g.ids.push(t.id)
    const received = receivedOf(t)
    const w = waitingTime(received, now)
    g.rows.push({ ...(({ id, ticketNumber, partner, topic }) => ({ id, ticketNumber, partner, topic }))(ref(t)), receivedAt: received.toISOString(), ageDays: w.waitingDays, waitingHours: w.waitingHours })
    g.longest = Math.max(g.longest, businessDaysBetween(t.onHoldAt ?? t.updatedAt, now))
    groups.set(key, g)
  }
  const byReason = [...groups].map(([reason, g]) => ({
    reason, count: g.ids.length, ticketIds: g.ids, longestDays: g.longest,
    tickets: g.rows.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt)),
  }))
    .sort((a, b) => b.count - a.count || b.longestDays - a.longestDays || a.reason.localeCompare(b.reason))
  return { count: byReason.reduce((n, r) => n + r.count, 0), byReason }
}

// ─── The action queue ─────────────────────────────────────────────────────────────────────────────────────

/** Severity rank of a reason on a given row (lower = more pressing). */
function reasonRank(r: QueueReason, row: { urgentOverdue: boolean; returned: QueueTicket['returned'] }): number {
  switch (r) {
    case 'urgent': return row.urgentOverdue ? 0 : 1
    case 'returned': return row.returned?.flagged ? 2 : 5
    case 'old': return 3
    case 'reminder': return 4
    case 'notStarted': return 6
  }
}

/**
 * Merge the per-rule sections into one queue: every ticket that needs action today appears once, carrying all its
 * reasons. Sorted by the row's most severe reason, then oldest received, then ticket number.
 */
export function buildQueue(
  raw: RawOpenTicket[],
  s: { notStarted: NotStartedSection; urgent: UrgentSection; aging: AgingSection; reminders: RemindersSection; returned: ReturnedSection },
  now: Date,
): QueueSection {
  const byId = new Map(raw.map(t => [t.id, t]))
  const rows = new Map<string, QueueTicket>()
  const add = (id: string, reason: QueueReason): QueueTicket | null => {
    const t = byId.get(id)
    if (!t) return null
    let row = rows.get(id)
    if (!row) {
      const received = receivedOf(t)
      row = {
        ...ref(t), ownerId: t.engineerId, status: t.status, receivedAt: received.toISOString(),
        ...(({ waitingDays, waitingHours }) => ({ ageDays: waitingDays, waitingHours }))(waitingTime(received, now)),
        reasons: [], rank: 99, urgentOverdue: false, reminder: null, returned: null,
      }
      rows.set(id, row)
    }
    if (!row.reasons.includes(reason)) row.reasons.push(reason)
    return row
  }
  for (const u of s.urgent.tickets) { const r = add(u.id, 'urgent'); if (r) r.urgentOverdue = u.overdue }
  for (const id of s.aging.buckets[2]?.ticketIds ?? []) add(id, 'old')
  for (const m of s.reminders.tickets) {
    const r = add(m.id, 'reminder'); if (r) r.reminder = { waitingDays: m.waitingDays, lastReminderAt: m.lastReminderAt }
  }
  for (const b of s.returned.tickets) {
    const r = add(b.id, 'returned'); if (r) r.returned = { daysSince: b.daysSince, flagged: b.flagged }
  }
  for (const n of s.notStarted.tickets) add(n.id, 'notStarted')

  const tickets = [...rows.values()]
  for (const row of tickets) {
    row.reasons.sort((a, b) => reasonRank(a, row) - reasonRank(b, row))
    row.rank = reasonRank(row.reasons[0], row)
  }
  tickets.sort((a, b) => a.rank - b.rank || a.receivedAt.localeCompare(b.receivedAt) || a.ticketNumber.localeCompare(b.ticketNumber))
  const counts = Object.fromEntries(QUEUE_REASONS.map(r => [r, tickets.filter(t => t.reasons.includes(r)).length])) as Record<QueueReason, number>
  return { tickets, counts }
}

const DAY_MS = 86_400_000

/**
 * Daily operations data. With `ownerId`, every list is limited to that engineer's tickets (the Today "My day" view) and
 * the team workload is skipped.
 */
export async function getDailyOpsData(now: Date = new Date(), opts: { ownerId?: string } = {}): Promise<DailyOpsData> {
  const settingsAll = await getDashboardSettings()
  const settings: DailyOpsSettings = {
    agingEdgeLow: settingsAll.agingEdgeLow,
    agingEdgeHigh: settingsAll.agingEdgeHigh,
    reminderAfterDays: settingsAll.reminderAfterDays,
    reopenWindowDays: settingsAll.reopenWindowDays,
    l2ReturnedUnansweredDays: settingsAll.l2ReturnedUnansweredDays,
  }
  const base = { isValidTicket: true, archivedAt: null, ...(opts.ownerId ? { engineerId: opts.ownerId } : {}) }
  const since30 = new Date(now.getTime() - 30 * DAY_MS)
  const [tickets, engineers, onHoldRows, returnedRows, solved] = await Promise.all([
    prisma.ticket.findMany({
      where: { ...base, status: { in: [...OPEN_STATUSES] } },
      select: {
        id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true, urgency: true,
        receivedAt: true, createdAt: true, engineerId: true,
        onHoldAt: true, onHoldReason: true, lastReminderAt: true, updatedAt: true,
        engineer: { select: { name: true } },
      },
    }),
    opts.ownerId ? Promise.resolve([]) : prisma.user.findMany({ where: { role: 'ENGINEER', active: true }, select: { id: true, name: true } }),
    // Fallback "on hold since" for tickets without onHoldAt.
    prisma.ticketHistory.findMany({
      where: {
        field: 'status', newValue: 'ON_HOLD',
        ticket: { ...base, status: 'ON_HOLD', onHoldReason: 'WAITING_PARTNER', onHoldAt: null },
      },
      select: { ticketId: true, oldValue: true, newValue: true, createdAt: true },
    }),
    // Status history of open tickets that have been back from L2 at least once.
    prisma.ticketHistory.findMany({
      where: {
        field: 'status',
        ticket: {
          ...base,
          status: { in: [...OPEN_STATUSES] },
          history: { some: { field: 'status', oldValue: 'ESCALATED_TO_L2' } },
        },
      },
      select: { ticketId: true, oldValue: true, newValue: true, createdAt: true },
    }),
    prisma.ticket.findMany({
      where: {
        ...base,
        status: { in: [...SOLVED_STATUSES] },
        OR: [{ solvedAt: { gte: since30 } }, { actualEnd: { gte: since30 } }],
      },
      select: {
        id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true,
        solvedAt: true, actualEnd: true, engineer: { select: { name: true } },
      },
    }),
  ])
  const raw = tickets as RawReminderTicket[]
  const engineerIds = engineers.map(e => e.id)
  const [awayNow, awayNext] = engineerIds.length ? await Promise.all([awayToday(engineerIds, now), awaySoon(engineerIds, undefined, now)]) : [new Map(), new Map()]
  const away = new Map([...awayNow].map(([id, p]) => [id, awayLabel(p)]))
  const soon = new Map([...awayNext].map(([id, p]) => [id, upcomingLabel(p)]))
  const sections = {
    notStarted: shapeNotStarted(raw, now),
    aging: shapeAging(raw, now, settings.agingEdgeLow, settings.agingEdgeHigh),
    urgent: shapeUrgent(raw, now),
    reminders: shapeReminders(raw, onHoldRows, now, settings.reminderAfterDays),
    returned: shapeReturned(raw, returnedRows, now, settings.l2ReturnedUnansweredDays),
  }
  return {
    generatedAt: now.toISOString(),
    settings,
    queue: buildQueue(raw, sections, now),
    ...sections,
    workload: shapeWorkload(engineers, opts.ownerId ? [] : raw, away, soon),
    onHold: shapeOnHold(raw, now),
    closing: shapeClosing(solved as RawSolvedTicket[], now, settings.reopenWindowDays),
  }
}
