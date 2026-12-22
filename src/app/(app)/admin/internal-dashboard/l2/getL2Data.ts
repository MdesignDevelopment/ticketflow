import { prisma } from '@/lib/prisma'
import {
  brusselsEndOfDay, brusselsStartOfDay, businessDaysBetween, weekOf, weeksEndingWith, type Week,
} from '@/lib/be-calendar'
import { groupRows, statusAt, type RowsByTicket, type StatusRow } from '@/lib/status-history'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { escalationReasonLabel, ESCALATION_REASONS, ESCALATION_REASON_LABEL } from '@/lib/escalation-reasons'
import { NO_TOPIC, topicsForCounting } from '@/lib/ticket-topics'
import type {
  IdCount, L2AgeBucket, L2AverageFigure, L2BucketKey, L2Breakdown, L2Compare, L2Data, L2OldestRow, L2WeekPoint,
} from './types'

const L2 = 'ESCALATED_TO_L2'
const TOP_TOPICS = 7
/** Label of the topics beyond the top ones (types.ts L2Data.byTopic). */
export const OTHER_TOPICS = 'Other topics'
const OLDEST = 20

export interface RawL2Ticket {
  id: string
  ticketNumber: string
  designPartner: string
  issueTopic: string | null
  status: string
  escalationReason: string | null
  receivedAt: Date | null
  createdAt: Date
  archivedAt: Date | null
}

const receivedOf = (t: RawL2Ticket) => t.receivedAt ?? t.createdAt

/** The status the ticket was created with: the old value of its first status change, or its current status. */
function initialStatus(ticket: RawL2Ticket, rows: StatusRow[]): string {
  return rows.length ? (rows[0].oldValue ?? ticket.status) : ticket.status
}

const idCount = (ids: Set<string>): IdCount => ({ count: ids.size, ticketIds: [...ids] })

/** Open / escalated / returned for each week. Weeks whose cut-off is before the history are unavailable. */
export function weeklySeries(
  tickets: RawL2Ticket[], rowsByTicket: RowsByTicket, weeks: Week[], now: Date, historyStart: Date | null,
): L2WeekPoint[] {
  const currentId = weekOf(now).id
  const escalated = new Map<string, Set<string>>()
  const returned = new Map<string, Set<string>>()
  const add = (m: Map<string, Set<string>>, week: string, id: string) => {
    let s = m.get(week)
    if (!s) m.set(week, (s = new Set()))
    s.add(id)
  }
  for (const t of tickets) {
    const rows = rowsByTicket.get(t.id) ?? []
    for (const r of rows) {
      if (r.newValue === L2) add(escalated, weekOf(r.createdAt).id, t.id)
      if (r.oldValue === L2) add(returned, weekOf(r.createdAt).id, t.id)
    }
    // Created directly at L2 (after the history began): counted in the week it was received.
    if (historyStart && receivedOf(t).getTime() >= historyStart.getTime() && initialStatus(t, rows) === L2) {
      add(escalated, weekOf(receivedOf(t)).id, t.id)
    }
  }

  return weeks.map(w => {
    const partial = w.id === currentId
    const cutoff = partial ? now : w.cutoff
    const available = !!historyStart && cutoff.getTime() >= historyStart.getTime()
    const base = { id: w.id, monday: w.monday, friday: w.friday, partial, available }
    if (!available) return { ...base, open: null, escalated: null, returned: null }
    const open = new Set<string>()
    for (const t of tickets) {
      if (statusAt(t, rowsByTicket.get(t.id) ?? [], cutoff) === L2) open.add(t.id)
    }
    return {
      ...base,
      open: idCount(open),
      escalated: idCount(escalated.get(w.id) ?? new Set()),
      returned: idCount(returned.get(w.id) ?? new Set()),
    }
  })
}

export interface Since {
  /** The escalation instant, or the lower bound (history start) when unknown. */
  at: Date
  known: boolean
}

/** When a ticket now at L2 was escalated. */
export function escalationSince(ticket: RawL2Ticket, rows: StatusRow[], historyStart: Date | null, now: Date): Since {
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].newValue === L2) return { at: rows[i].createdAt, known: true }
  }
  const received = receivedOf(ticket)
  if (historyStart && received.getTime() >= historyStart.getTime()) return { at: received, known: true }
  return { at: historyStart ?? now, known: false }
}

export function ageBucket(age: number, short: number, long: number): L2BucketKey {
  if (age < short) return 'short'
  if (age <= long) return 'mid'
  return 'long'
}

/**
 * Words for the age buckets. With the agreed default edges (5 and 20 business days) they read as weeks/month;
 * when an admin changes the edges in Settings the words follow the real numbers.
 */
export function bucketLabels(short: number, long: number): Record<L2BucketKey, string> {
  if (short === 5 && long === 20) return { short: 'Under 1 week', mid: '1–4 weeks', long: 'Over a month' }
  return { short: `Under ${short} business days`, mid: `${short}–${long} business days`, long: `Over ${long} business days` }
}

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * Average business days at L2 of the returns inside [start, end]: each return is measured from the ticket's latest
 * escalation before it. A return with no escalation row before it is excluded and counted in `excluded`.
 */
export function averageReturned(rowsByTicket: RowsByTicket, start: Date, end: Date): L2AverageFigure {
  let sum = 0
  let counted = 0
  let excluded = 0
  const ids = new Set<string>()
  for (const [ticketId, rows] of rowsByTicket) {
    rows.forEach((r, i) => {
      if (r.oldValue !== L2) return
      const t = r.createdAt.getTime()
      if (t < start.getTime() || t > end.getTime()) return
      ids.add(ticketId)
      let esc: StatusRow | null = null
      for (let j = i - 1; j >= 0; j--) {
        if (rows[j].newValue === L2) { esc = rows[j]; break }
      }
      if (!esc) { excluded++; return }
      sum += businessDaysBetween(esc.createdAt, r.createdAt)
      counted++
    })
  }
  return { average: counted ? round1(sum / counted) : null, counted, excluded, ticketIds: [...ids] }
}

export function averageOpen(ages: Array<{ id: string; ageDays: number; known: boolean }>): L2AverageFigure {
  const known = ages.filter(a => a.known)
  const sum = known.reduce((s, a) => s + a.ageDays, 0)
  return {
    average: known.length ? round1(sum / known.length) : null,
    counted: known.length,
    excluded: ages.length - known.length,
    ticketIds: ages.map(a => a.id),
  }
}

const parse = (d: string) => new Date(`${d}T00:00:00Z`)
const addDays = (d: string, n: number) => new Date(parse(d).getTime() + n * 86_400_000).toISOString().slice(0, 10)

/** The calendar days just before `from`, as many as from..to inclusive. */
export function previousPeriod(from: string, to: string): { prevFrom: string; prevTo: string } {
  const len = Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000) + 1
  return { prevFrom: addDays(from, -len), prevTo: addDays(from, -1) }
}

const JIRA_RE = /https?:\/\/[^\s)>\]"']*atlassian\.net[^\s)>\]"']*/

export function jiraUrl(text: string | null): string | null {
  const m = JIRA_RE.exec(text ?? '')
  return m ? m[0].replace(/[.,;:]+$/, '') : null
}

export interface L2Input {
  tickets: RawL2Ticket[]
  rows: StatusRow[]
  historyStart: Date | null
  now: Date
  from: string
  to: string
  edges: { short: number; long: number }
  trendWeeks: number
  /** Descriptions by ticket id for the oldest tickets (Jira links). */
  descriptions?: Map<string, string | null>
}

export interface OpenAge { ticket: RawL2Ticket; ageDays: number; since: Since }

/** Open-now tickets (status at L2, not archived) with their age. */
export function openAges(input: Pick<L2Input, 'tickets' | 'rows' | 'historyStart' | 'now'>, rowsByTicket: RowsByTicket): OpenAge[] {
  const { tickets, historyStart, now } = input
  return tickets
    .filter(t => t.status === L2 && !t.archivedAt)
    .map(t => {
      const since = escalationSince(t, rowsByTicket.get(t.id) ?? [], historyStart, now)
      return { ticket: t, since, ageDays: businessDaysBetween(since.at, now) }
    })
}

const cmp = (cur: IdCount | null | undefined, prev: IdCount | null | undefined): L2Compare => ({ current: cur ?? null, previous: prev ?? null })

export function buildL2Data(input: L2Input): L2Data {
  const { tickets, historyStart, now, from, to, edges } = input
  const rowsByTicket = groupRows(input.rows)
  const trend = Math.max(input.trendWeeks, 2)
  const weeks = weeksEndingWith(weekOf(now), trend)
  const series = weeklySeries(tickets, rowsByTicket, weeks, now, historyStart)
  const cur = series[series.length - 1]
  const prev = series[series.length - 2]

  const prevP = previousPeriod(from, to)
  const range = (a: string, b: string) => averageReturned(rowsByTicket, brusselsStartOfDay(a), brusselsEndOfDay(b))

  const ages = openAges(input, rowsByTicket)
  const labels = bucketLabels(edges.short, edges.long)
  const buckets: L2AgeBucket[] = (['short', 'mid', 'long'] as const).map(key => {
    const ids = ages.filter(a => ageBucket(a.ageDays, edges.short, edges.long) === key).map(a => a.ticket.id)
    return { key, label: labels[key], count: ids.length, ticketIds: ids }
  })

  const oldest: L2OldestRow[] = [...ages]
    .sort((a, b) => b.ageDays - a.ageDays || Number(a.since.known) - Number(b.since.known) || a.ticket.ticketNumber.localeCompare(b.ticket.ticketNumber))
    .slice(0, OLDEST)
    .map(a => ({
      id: a.ticket.id,
      ticketNumber: a.ticket.ticketNumber,
      partner: a.ticket.designPartner,
      reason: escalationReasonLabel(a.ticket.escalationReason),
      topic: a.ticket.issueTopic?.trim() || null,
      ageDays: a.ageDays,
      sinceKnown: a.since.known,
      since: a.since.known ? a.since.at.toISOString() : null,
      jiraUrl: jiraUrl(input.descriptions?.get(a.ticket.id) ?? null),
    }))

  const byReasonMap = new Map<string, string[]>()
  for (const r of ESCALATION_REASONS) byReasonMap.set(ESCALATION_REASON_LABEL[r], [])
  byReasonMap.set('Not set', [])
  for (const a of ages) {
    const label = escalationReasonLabel(a.ticket.escalationReason)
    const list = byReasonMap.get(label)
    if (list) list.push(a.ticket.id)
    else byReasonMap.set(label, [a.ticket.id])
  }
  const byReason: L2Breakdown[] = [...byReasonMap].map(([label, ids]) => ({ label, count: ids.length, ticketIds: ids }))

  const byTopicMap = new Map<string, string[]>()
  for (const a of ages) {
    for (const topic of topicsForCounting(a.ticket.issueTopic)) {
      const list = byTopicMap.get(topic)
      if (list) list.push(a.ticket.id)
      else byTopicMap.set(topic, [a.ticket.id])
    }
  }
  const topics = [...byTopicMap].filter(([label]) => label !== NO_TOPIC)
    .map(([label, ids]) => ({ label, count: ids.length, ticketIds: ids }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  const byTopic: L2Breakdown[] = topics.slice(0, TOP_TOPICS)
  if (topics.length > TOP_TOPICS) {
    const ids = [...new Set(topics.slice(TOP_TOPICS).flatMap(t => t.ticketIds))]
    byTopic.push({ label: OTHER_TOPICS, count: ids.length, ticketIds: ids })
  }
  const noTopic = byTopicMap.get(NO_TOPIC)
  if (noTopic) byTopic.push({ label: NO_TOPIC, count: noTopic.length, ticketIds: noTopic })

  return {
    generatedAt: now.toISOString(),
    historyStart: historyStart ? historyStart.toISOString() : null,
    period: { from, to, ...prevP },
    edges,
    headline: {
      open: cmp(cur.open, prev?.open),
      escalated: cmp(cur.escalated, prev?.escalated),
      returned: cmp(cur.returned, prev?.returned),
      avgReturned: { current: range(from, to), previous: range(prevP.prevFrom, prevP.prevTo) },
    },
    weeks: series.slice(-input.trendWeeks),
    age: { buckets, oldest, unknownSince: ages.filter(a => !a.since.known).length },
    byReason,
    byTopic,
    avgOpen: averageOpen(ages.map(a => ({ id: a.ticket.id, ageDays: a.ageDays, known: a.since.known }))),
  }
}

/** Tickets at L2 now or that were ever at L2 according to the status history. */
const L2_TICKETS = {
  isValidTicket: true,
  OR: [
    { status: 'ESCALATED_TO_L2' as const },
    { history: { some: { field: 'status', OR: [{ oldValue: L2 }, { newValue: L2 }] } } },
  ],
}

export async function getL2Data(opts: { from: string; to: string; now?: Date }): Promise<L2Data> {
  const now = opts.now ?? new Date()
  const [settings, first, tickets, rows] = await Promise.all([
    getDashboardSettings(),
    prisma.ticketHistory.aggregate({ _min: { createdAt: true } }),
    prisma.ticket.findMany({
      where: L2_TICKETS,
      select: {
        id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true, escalationReason: true,
        receivedAt: true, createdAt: true, archivedAt: true,
      },
    }),
    prisma.ticketHistory.findMany({
      where: { field: 'status', ticket: L2_TICKETS },
      select: { ticketId: true, createdAt: true, oldValue: true, newValue: true },
      orderBy: { createdAt: 'asc' },
    }),
  ])
  const historyStart = first._min.createdAt
  const edges = { short: settings.l2AgeEdgeShort, long: settings.l2AgeEdgeLong }
  const base = { tickets: tickets as RawL2Ticket[], rows, historyStart, now, from: opts.from, to: opts.to, edges, trendWeeks: settings.trendWeeks }

  // Only the 20 oldest need their description (Jira link).
  const oldestIds = buildL2Data(base).age.oldest.map(r => r.id)
  const desc = oldestIds.length
    ? await prisma.ticket.findMany({ where: { id: { in: oldestIds } }, select: { id: true, description: true } })
    : []
  return buildL2Data({ ...base, descriptions: new Map(desc.map(d => [d.id, d.description])) })
}


/** Business days at L2 of every escalation open now (as the age groups count them): the Settings page previews on them. */
export async function getOpenL2Ages(now = new Date()): Promise<number[]> {
  const open = { isValidTicket: true, status: L2 as 'ESCALATED_TO_L2', archivedAt: null }
  const [first, tickets, rows] = await Promise.all([
    prisma.ticketHistory.aggregate({ _min: { createdAt: true } }),
    prisma.ticket.findMany({
      where: open,
      select: {
        id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true, escalationReason: true,
        receivedAt: true, createdAt: true, archivedAt: true,
      },
    }),
    prisma.ticketHistory.findMany({
      where: { field: 'status', ticket: open },
      select: { ticketId: true, createdAt: true, oldValue: true, newValue: true },
      orderBy: { createdAt: 'asc' },
    }),
  ])
  return openAges({ tickets: tickets as RawL2Ticket[], rows, historyStart: first._min.createdAt, now }, groupRows(rows)).map(a => a.ageDays)
}
