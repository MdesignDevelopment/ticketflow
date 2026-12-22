// Server-side loader for the weekly report figures (the `server-only` package is not installed).
import { prisma } from '@/lib/prisma'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { isSolvedStatus } from '@/lib/co-engineers'
import type { DayRange } from '@/lib/time-frames'
import {
  completionSplit, periodFigures, weeklySeries, weeksForFrame,
  type CompletionSplit, type PeriodFigures, type WeekPoint,
} from '@/lib/report-figures'
import { computeChart, type ChartConfig, type ChartResult, type ChartTicket } from '@/lib/custom-chart'
import { chartLabel, chartWeekLabel } from '@/lib/custom-chart-labels'

export interface ReportFigures {
  /** ISO instant of the oldest status history row; null when there is no history at all. */
  historyStart: string | null
  current: PeriodFigures
  previous: PeriodFigures | null
  weeks: WeekPoint[]
  split: CompletionSplit
  /** Custom chart blocks of the report, by block id. */
  charts?: Record<string, ChartResult>
  generatedAt: string
}

/** A custom chart block to compute with the figures. */
export interface ChartRequest { id: string; config: ChartConfig }

const OPEN = ['NOT_YET_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'ESCALATED_TO_L2', 'REOPENED'] as const

/**
 * The report population (valid, not archived) with its status history, and the start of the history.
 * With `since`, only tickets that can affect figures from that instant on are loaded (received, solved or changed since
 * then, or still open now); each loaded ticket keeps its full history, so every figure is unchanged.
 */
export async function loadFigureTickets(since?: Date): Promise<{ tickets: ChartTicket[]; historyStart: Date | null }> {
  const where = {
    isValidTicket: true, archivedAt: null,
    ...(since ? {
      OR: [
        { receivedAt: { gte: since } }, { createdAt: { gte: since } }, { status: { in: [...OPEN] } },
        { solvedAt: { gte: since } }, { actualEnd: { gte: since } },
        { history: { some: { field: 'status', createdAt: { gte: since } } } },
      ],
    } : {}),
  }
  const [first, tickets, rows] = await Promise.all([
    prisma.ticketHistory.aggregate({ _min: { createdAt: true } }),
    prisma.ticket.findMany({
      where,
      select: {
        id: true, receivedAt: true, createdAt: true, status: true, actualEnd: true, isOutlier: true,
        designPartner: true, subcontractor: true, popZone: true, issueTopic: true, urgency: true, issueType: true,
        category: true, escalationReason: true, engineer: { select: { name: true } },
        // A solved ticket's "engineer" is whoever marked it solved (the credit rule of src/lib/co-engineers.ts).
        solvedBy: { select: { name: true } },
      },
    }),
    prisma.ticketHistory.findMany({
      where: { field: 'status', ticket: where },
      select: { ticketId: true, createdAt: true, oldValue: true, newValue: true },
      orderBy: { createdAt: 'asc' },
    }),
  ])
  const byTicket = new Map<string, ChartTicket['statusRows']>()
  for (const r of rows) {
    const list = byTicket.get(r.ticketId)
    const change = { oldValue: r.oldValue, newValue: r.newValue, createdAt: r.createdAt }
    if (list) list.push(change)
    else byTicket.set(r.ticketId, [change])
  }
  return {
    historyStart: first._min.createdAt,
    tickets: tickets.map(t => ({
      id: t.id,
      receivedAt: t.receivedAt ?? t.createdAt,
      status: t.status,
      actualEnd: t.actualEnd,
      isOutlier: t.isOutlier,
      statusRows: byTicket.get(t.id) ?? [],
      attrs: {
        designPartner: t.designPartner.trim() || null, subcontractor: t.subcontractor.trim() || null,
        popZone: t.popZone.trim() || null, issueTopic: t.issueTopic?.trim() || null, engineer: (isSolvedStatus(t.status) ? t.solvedBy?.name : null) ?? t.engineer?.name ?? null,
        urgency: t.urgency, issueType: t.issueType, category: t.category,
        escalationReason: t.escalationReason,
      },
    })),
  }
}

/** Loads what the figures of `current` (and its weeks, and `previous`) need, once. */
async function loadForFrame(opts: { current: DayRange; previous: DayRange | null }, now: Date) {
  const settings = await getDashboardSettings()
  const weeks = weeksForFrame(opts.current, settings.trendWeeks, now)
  // Load only what can touch the earliest day shown (a week of margin covers weekend/holiday shifts).
  const days = [weeks[0]?.monday, opts.current.from, opts.previous?.from].filter((d): d is string => !!d).sort()
  const since = opts.current.from && days[0] ? new Date(Date.parse(`${days[0]}T00:00:00Z`) - 7 * 86_400_000) : undefined
  const { tickets, historyStart } = await loadFigureTickets(since)
  // Without any history nothing can be reconstructed: use a start in the future so every ticket is "before" it.
  return { weeks, tickets, historyStart, start: historyStart ?? new Date(8.64e15) }
}

function chartFor(config: ChartConfig, current: DayRange, data: Awaited<ReturnType<typeof loadForFrame>>, now: Date): ChartResult {
  return computeChart(config, data.tickets, {
    period: { from: current.from ?? '0000-01-01', to: current.to ?? '9999-12-31' },
    weeks: data.weeks, historyStart: data.start, now, label: chartLabel, weekLabel: chartWeekLabel,
  })
}

export async function getReportFigures(
  opts: { current: DayRange; previous: DayRange | null }, now: Date = new Date(), charts: ChartRequest[] = [],
): Promise<ReportFigures> {
  const data = await loadForFrame(opts, now)
  const { weeks, tickets, historyStart, start } = data
  return {
    historyStart: historyStart ? historyStart.toISOString() : null,
    current: periodFigures(tickets, opts.current, start, now),
    previous: opts.previous ? periodFigures(tickets, opts.previous, start, now) : null,
    weeks: weeklySeries(tickets, weeks, start, now),
    split: completionSplit(tickets, opts.current, now),
    ...(charts.length ? { charts: Object.fromEntries(charts.map(c => [c.id, chartFor(c.config, opts.current, data, now)])) } : {}),
    generatedAt: now.toISOString(),
  }
}

/** One custom chart for a report period (the editor's live preview). */
export async function getChartResult(current: DayRange, config: ChartConfig, now: Date = new Date()): Promise<ChartResult> {
  return chartFor(config, current, await loadForFrame({ current, previous: null }, now), now)
}
