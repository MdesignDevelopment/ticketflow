import { startOfWeek, subDays, subWeeks, addWeeks } from 'date-fns'
import { prisma } from '@/lib/prisma'
import { jiraUrl } from '@/lib/jira-link'
import { RULES, OPEN_STATUSES, ACTIVE_STATUSES, DONE_STATUSES } from '@/lib/dashboard-rules'
import {
  businessDaysSince, addBusinessDaysTo, isSameDay, formatDayMonth, formatWeekdayDayMonth, formatTime,
} from '@/lib/business-days'
import { ON_HOLD_REASON, ON_HOLD_REASONS, REASON_NOT_SET, isOnHoldReason } from '@/lib/on-hold-reasons'
import type {
  TodayData, TicketRef, TodayAlert, WaitingTicket, WaitingReason, EngineerLoad,
  OldTicket, OnHoldSummary, BackFromL2Row, ClosingRow, TodayScope, L2Overview, AgeBucket,
} from './types'

const BASE = { isValidTicket: true, archivedAt: null } as const
const WAITING_STATUSES = ['ON_HOLD', 'ESCALATED_TO_L2'] as const

function ref(t: { id: string; ticketNumber: string; designPartner: string; issueTopic: string | null; engineerId: string; engineer: { name: string }; startDate: Date }): TicketRef {
  return { id: t.id, ticketNumber: t.ticketNumber, partner: t.designPartner, topic: t.issueTopic?.trim() || null, owner: t.engineer.name, ownerId: t.engineerId, startDate: t.startDate.toISOString() }
}

function firstLine(text: string | null): string | null {
  const line = (text ?? '').split(/\r?\n/).map(l => l.trim()).find(l => l.length > 0)
  if (!line) return null
  return line.length > 120 ? line.slice(0, 119).trimEnd() + '…' : line
}


export async function getTodayData(opts: { scope: TodayScope; viewerId: string; now?: Date }): Promise<TodayData> {
  const { scope, viewerId } = opts
  const now = opts.now ?? new Date()
  const own = scope === 'mine' ? { engineerId: viewerId } : {}
  const engineerSelect = { select: { name: true } } as const
  const thisMonday = startOfWeek(now, { weekStartsOn: 1 })
  const firstMonday = subWeeks(thisMonday, 7)
  const flowSince = subDays(now, RULES.l2FlowWeeks * 7)
  const LOAD_STATUSES = ['NOT_YET_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'] as const

  const [open, waitingHistory, backHistory, doneRecent, users, teamCounts, l2History, scopeTeamCount, scopeMineCount] = await Promise.all([
    prisma.ticket.findMany({
      where: { ...BASE, ...own, status: { in: [...OPEN_STATUSES] } },
      select: {
        id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true, urgency: true,
        startDate: true, createdAt: true, updatedAt: true, onHoldAt: true, onHoldReason: true, lastReminderAt: true, description: true, engineerId: true,
        engineer: engineerSelect,
      },
    }),
    // Status rows that moved a currently-waiting ticket into its waiting status.
    prisma.ticketHistory.findMany({
      where: {
        field: 'status',
        newValue: { in: [...WAITING_STATUSES] },
        ticket: { ...BASE, ...own, status: { in: [...WAITING_STATUSES] } },
      },
      select: { ticketId: true, newValue: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    // Rows that left ESCALATED_TO_L2 recently (calendar pre-filter; business days checked in TS).
    prisma.ticketHistory.findMany({
      where: {
        field: 'status',
        oldValue: 'ESCALATED_TO_L2',
        createdAt: { gte: subDays(now, 14) },
        ticket: { ...BASE, ...own, status: { not: 'ESCALATED_TO_L2' } },
      },
      select: {
        createdAt: true,
        ticket: {
          select: {
            id: true, ticketNumber: true, designPartner: true, issueTopic: true, status: true, startDate: true, engineerId: true,
            engineer: engineerSelect,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.ticket.findMany({
      where: { ...BASE, ...own, status: { in: [...DONE_STATUSES] }, actualEnd: { gte: subDays(now, 14) } },
      select: {
        id: true, ticketNumber: true, designPartner: true, issueTopic: true, actualEnd: true, startDate: true, engineerId: true,
        engineer: engineerSelect,
      },
    }),
    prisma.user.findMany({
      where: { active: true, role: { in: ['ENGINEER', 'ADMIN'] } },
      select: { id: true, name: true, role: true },
    }),
    // Team-wide open counts per engineer (workload ignores the scope).
    scope === 'mine'
      ? prisma.ticket.groupBy({
          by: ['engineerId'], _count: { _all: true },
          where: { ...BASE, status: { in: [...LOAD_STATUSES] } },
        })
      : Promise.resolve(null),
    // Status changes into / out of L2 over 8 weeks (archived tickets still count).
    prisma.ticketHistory.findMany({
      where: {
        field: 'status',
        createdAt: { gte: firstMonday },
        OR: [{ newValue: 'ESCALATED_TO_L2' }, { oldValue: 'ESCALATED_TO_L2' }],
        ticket: { isValidTicket: true, ...own },
      },
      select: { oldValue: true, newValue: true, createdAt: true },
    }),
    // Open ticket counts for the Team / Mine switch, whatever the active scope.
    prisma.ticket.count({ where: { ...BASE, status: { in: [...OPEN_STATUSES] } } }),
    prisma.ticket.count({ where: { ...BASE, engineerId: viewerId, status: { in: [...OPEN_STATUSES] } } }),
  ])

  const byStatus = (s: string) => open.filter(t => t.status === s)
  const notStarted = byStatus('NOT_YET_STARTED')
  const onHold = byStatus('ON_HOLD')
  const escalated = byStatus('ESCALATED_TO_L2')
  const age = (t: { startDate: Date }) => businessDaysSince(t.startDate, now)

  // --- Age buckets (active only) ---
  const active = open.filter(t => (ACTIVE_STATUSES as readonly string[]).includes(t.status))
  let b01 = 0, b13 = 0
  const oldTickets: OldTicket[] = []
  for (const t of active) {
    const a = age(t)
    if (a > RULES.oldTicketDays) oldTickets.push({ ...ref(t), status: t.status, ageDays: a })
    else if (a <= 1) b01++
    else b13++
  }
  oldTickets.sort((x, y) => y.ageDays - x.ageDays)
  const ageBuckets = [
    { label: '0–1 day', count: b01 },
    { label: '1–3 days', count: b13 },
    { label: '3+ days', count: oldTickets.length },
  ]

  // --- Waiting (on hold + L2) ---
  const latestSince = new Map<string, Date>() // key: ticketId|status; rows are newest first
  for (const h of waitingHistory) {
    const key = `${h.ticketId}|${h.newValue}`
    if (!latestSince.has(key)) latestSince.set(key, h.createdAt)
  }
  const clockStarts = new Map<string, Date>() // reminder clock start per on-hold ticket
  const toWaiting = (t: (typeof open)[number]): WaitingTicket => {
    const reason: WaitingReason = t.status === 'ON_HOLD' ? 'ON_HOLD' : 'L2'
    const since = reason === 'ON_HOLD'
      ? (t.onHoldAt ?? latestSince.get(`${t.id}|${t.status}`) ?? t.updatedAt)
      : (latestSince.get(`${t.id}|${t.status}`) ?? t.startDate)
    const waitingDays = businessDaysSince(since, now)
    const holdReason = reason === 'ON_HOLD' && isOnHoldReason(t.onHoldReason) ? t.onHoldReason : null
    const lastReminderAt = reason === 'ON_HOLD' ? t.lastReminderAt : null
    const clockStart = lastReminderAt && lastReminderAt > since ? lastReminderAt : since
    clockStarts.set(t.id, clockStart)
    const reminderDue = holdReason !== null && ON_HOLD_REASON[holdReason].reminders
      && businessDaysSince(clockStart, now) >= RULES.reminderAfterDays
    let nextAction: string
    if (reason === 'L2') nextAction = 'Follow up the L2 fix'
    else if (holdReason === null) nextAction = REASON_NOT_SET.action
    else if (holdReason === 'WAITING_PARTNER') {
      nextAction = reminderDue
        ? 'Send reminder today'
        : 'Next reminder ' + formatWeekdayDayMonth(addBusinessDaysTo(clockStart, RULES.reminderAfterDays))
    } else nextAction = ON_HOLD_REASON[holdReason].action
    return {
      ...ref(t), reason, note: firstLine(t.description), since: since.toISOString(),
      waitingDays, nextAction, reminderDue, jiraUrl: jiraUrl(t.description),
      holdReason, lastReminderAt: lastReminderAt ? lastReminderAt.toISOString() : null,
    }
  }
  const longestFirst = (a: WaitingTicket, b: WaitingTicket) => b.waitingDays - a.waitingDays
  const onHoldTickets = onHold.map(toWaiting).sort(longestFirst)
  const l2Tickets = escalated.map(toWaiting).sort(longestFirst)

  const reminders = onHoldTickets.filter(w => w.reminderDue).map(w => ({
    id: w.id, ticketNumber: w.ticketNumber, partner: w.partner, topic: w.topic, owner: w.owner, ownerId: w.ownerId, startDate: w.startDate,
    waitingDays: businessDaysSince(clockStarts.get(w.id) ?? new Date(w.since), now),
    lastReminderAt: w.lastReminderAt,
  }))
  const byReason: OnHoldSummary['byReason'] = ON_HOLD_REASONS.map(r => ({
    reason: r, count: onHoldTickets.filter(w => w.holdReason === r).length,
  }))
  const notSet = onHoldTickets.filter(w => w.holdReason === null).length
  if (notSet > 0) byReason.push({ reason: 'NOT_SET', count: notSet })
  const onHoldSummary: OnHoldSummary = {
    count: onHoldTickets.length,
    byReason,
    remindersDue: reminders.length,
    longestDays: onHoldTickets.reduce((m, w) => Math.max(m, w.waitingDays), 0),
  }

  // --- Back from L2 (latest return per ticket; history is newest first) ---
  const backFromL2: BackFromL2Row[] = []
  const seen = new Set<string>()
  for (const h of backHistory) {
    const t = h.ticket
    if (seen.has(t.id)) continue
    seen.add(t.id)
    if (businessDaysSince(h.createdAt, now) > RULES.backFromL2Days) continue
    const isDone = (DONE_STATUSES as readonly string[]).includes(t.status)
    if (isDone && !(t.status === 'DONE_BY_L2' && isSameDay(h.createdAt, now))) continue
    backFromL2.push({ ...ref(t), returnedAt: h.createdAt.toISOString(), status: t.status })
  }

  // --- Closing today ---
  const closingToday: ClosingRow[] = doneRecent
    .filter(t => t.actualEnd && isSameDay(addBusinessDaysTo(t.actualEnd, RULES.reopenWindowDays), now))
    .map(t => ({ ...ref(t), solvedAt: t.actualEnd!.toISOString() }))

  // --- Workload ---
  const openByEngineer = new Map<string, number>()
  // Tickets parked with L2 are not in the engineer's hands, so they don't count as load.
  if (teamCounts) for (const g of teamCounts) openByEngineer.set(g.engineerId, g._count._all)
  else for (const t of open) if (t.status !== 'ESCALATED_TO_L2') openByEngineer.set(t.engineerId, (openByEngineer.get(t.engineerId) ?? 0) + 1)
  const people = users
    .map(u => ({ id: u.id, name: u.name, open: openByEngineer.get(u.id) ?? 0, role: u.role }))
    .filter(u => u.role === 'ENGINEER' || u.open > 0)
  const minOpen = people.length ? Math.min(...people.map(p => p.open)) : 0
  const workload: EngineerLoad[] = people
    .map(p => ({
      id: p.id, name: p.name, open: p.open,
      level: p.open >= RULES.highLoadAt ? 'high' as const : p.open === minOpen ? 'available' as const : 'normal' as const,
    }))
    .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name))
  const suggestedEngineers = workload.filter(w => w.level !== 'high' && w.open === minOpen).map(w => w.name)

  // --- L2 overview ---
  const [e1, e2, e3] = RULES.l2AgeEdges
  const l2Buckets = [0, 0, 0, 0]
  for (const t of l2Tickets) l2Buckets[t.waitingDays <= e1 ? 0 : t.waitingDays <= e2 ? 1 : t.waitingDays <= e3 ? 2 : 3]++
  const l2AgeLabels = [`0–${e1} days`, `${e1 + 1}–${e2} days`, `${e2 + 1}–${e3} days`, `${e3 + 1}+ days`]
  const l2AgeBuckets: AgeBucket[] = l2AgeLabels.map((label, i) => ({ label, count: l2Buckets[i] }))

  const topicCounts = new Map<string, number>()
  for (const t of l2Tickets) {
    const k = t.topic ?? 'No topic'
    topicCounts.set(k, (topicCounts.get(k) ?? 0) + 1)
  }
  const topicsSorted = [...topicCounts].map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
  const byTopic = topicsSorted.slice(0, RULES.l2TopTopics)
  const otherCount = topicsSorted.slice(RULES.l2TopTopics).reduce((n, t) => n + t.count, 0)
  if (otherCount > 0) byTopic.push({ topic: 'Other', count: otherCount })

  const weekStarts = Array.from({ length: 8 }, (_, i) => addWeeks(firstMonday, i))
  const weekly = weekStarts.map(m => ({ weekLabel: formatDayMonth(m), escalated: 0, returned: 0 }))
  let flowEscalated = 0, flowReturned = 0
  for (const h of l2History) {
    const idx = Math.floor((h.createdAt.getTime() - firstMonday.getTime()) / (7 * 86400000))
    const w = weekly[Math.min(Math.max(idx, 0), 7)]
    const inFlow = h.createdAt >= flowSince
    if (h.newValue === 'ESCALATED_TO_L2') { w.escalated++; if (inFlow) flowEscalated++ }
    if (h.oldValue === 'ESCALATED_TO_L2') { w.returned++; if (inFlow) flowReturned++ }
  }
  const l2NetGrowth = flowEscalated - flowReturned
  const l2: L2Overview = {
    open: l2Tickets.length,
    ageBuckets: l2AgeBuckets,
    byTopic,
    flow: { weeks: RULES.l2FlowWeeks, escalated: flowEscalated, returned: flowReturned },
    weekly,
    tickets: l2Tickets,
    missingJira: l2Tickets.filter(t => !t.jiraUrl).length,
  }

  // --- Alerts ---
  const alerts: TodayAlert[] = []
  const urgent = notStarted.filter(t => t.urgency === 'HIGH').sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  if (urgent.length > 0) {
    const received = (d: Date) => formatDayMonth(d) === formatDayMonth(now) ? `received ${formatTime(d)}` : `received ${formatDayMonth(d)}`
    const detail = urgent.length === 1
      ? `${urgent[0].ticketNumber} · ${urgent[0].designPartner} · ${received(urgent[0].createdAt)}`
      : urgent.slice(0, 3).map(t => t.ticketNumber).join(', ') + (urgent.length > 3 ? ` +${urgent.length - 3} more` : '')
    alerts.push({
      id: 'urgent-not-picked-up', tone: 'danger',
      title: urgent.length === 1 ? '1 urgent ticket not picked up' : `${urgent.length} urgent tickets not picked up`,
      detail, tickets: urgent.map(ref),
    })
  }
  if (l2NetGrowth >= RULES.l2NetGrowthAlertAt) {
    alerts.push({
      id: 'l2-backlog-growing', tone: 'danger', title: 'L2 backlog growing',
      detail: `${flowEscalated} escalated, ${flowReturned} returned in the last ${RULES.l2FlowWeeks} weeks (+${l2NetGrowth})`,
      tickets: [],
    })
  }
  const stale = notStarted.filter(t => age(t) >= 1).sort((x, y) => age(y) - age(x))
  if (stale.length > 0) {
    const oldest = age(stale[0])
    alerts.push({
      id: 'not-started-since-yesterday', tone: 'warning',
      title: `${stale.length} ${stale.length === 1 ? 'ticket' : 'tickets'} not yet started`,
      detail: oldest === 1 ? 'Since yesterday' : `Oldest waiting ${oldest} business days`,
      tickets: stale.map(ref),
    })
  }

  return {
    generatedAt: now.toISOString(),
    scope,
    viewerId,
    scopeCounts: { team: scopeTeamCount, mine: scopeMineCount },
    alerts,
    kpis: {
      notStarted: notStarted.length,
      onHold: onHold.length,
      l2Open: escalated.length,
      l2NetGrowth,
      olderThan: oldTickets.length,
      urgentWaiting: urgent.length,
      remindersDue: reminders.length,
      backFromL2: backFromL2.length,
    },
    ageBuckets,
    oldTickets,
    workload,
    suggestedEngineers,
    onHoldSummary,
    onHold: onHoldTickets,
    l2,
    reminders,
    backFromL2,
    closingToday,
  }
}
