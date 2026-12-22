import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { brusselsYmd, type DayRange } from '@/lib/time-frames'
import { businessDaysSince } from '@/lib/business-days'
import { isBusinessDay } from '@/lib/be-calendar'
import { OPEN_STATUSES } from '@/lib/dashboard-rules'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { monthLabel, monthsOf, resolveTrendPeriod, type TrendPeriod } from '@/lib/trend-periods'
import type { Compared, ComparedRate, MonthPoint, PartnerRow, Rate, TopicRow, TrendsData } from './types'

export type { TrendsData } from './types'

// ─── helpers ─────────────────────────────────────────────────────────────────
const round1 = (n: number) => Math.round(n * 10) / 10
const pctOf = (count: number, of: number) => (of ? round1((count / of) * 100) : null)
const rate = (count: number, of: number): Rate => ({ pct: pctOf(count, of), count, of })

/** Nearest-rank percentile of a numeric list; null when empty. */
function percentile(values: number[], p: number): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  return s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)]
}

const inRange = (day: string, r: DayRange) => (!r.from || day >= r.from) && (!r.to || day <= r.to)

function monthEnd(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

/** Belgian business days (weekends and public holidays skipped) in the inclusive yyyy-mm-dd range. */
function businessDaysIn(from: string, to: string): number {
  let n = 0
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    if (isBusinessDay(d.toISOString().slice(0, 10))) n++
  }
  return n
}

/** Number of months in the range, the last unfinished one counted pro rata by business days elapsed. */
function monthWeight(months: string[], rangeTo: string | null, today: string): number {
  const to = rangeTo ?? today
  let w = 0
  for (const m of months) {
    const start = `${m}-01`
    const end = monthEnd(m)
    if (to >= end) { w += 1; continue }
    const total = businessDaysIn(start, end)
    w += total ? businessDaysIn(start, to) / total : 0
  }
  return w
}

const CATEGORY_LABELS: Record<string, string> = { CATEGORY_1: 'Category 1', CATEGORY_2: 'Category 2', CATEGORY_3: 'Category 3' }
const ISSUE_TYPE_LABELS: Record<string, string> = { MARLIN_ISSUE: 'Marlin', COMSOF_ISSUE: 'Comsof' }
const NO_TOPIC = 'No topic'

interface T {
  startDay: string
  endDay: string | null
  startMonth: string
  endMonth: string | null
  resolved: boolean
  /** Business days start→end, only for resolved, non-outlier tickets with an actualEnd. */
  days: number | null
  partner: string
  category: string | null
  issueType: string
  status: string
  escalated: boolean
  userCouldSolve: boolean
  documented: boolean
  avoidable: boolean
  docStatus: string | null
  topics: string[]
}

/**
 * @param filter Extra ticket conditions (the PDF export's partner, engineer… filters), AND-ed with the population.
 *   Every figure is then computed over the filtered tickets only.
 */
export async function getTrendsData(period: TrendPeriod, now = new Date(), filter?: Prisma.TicketWhereInput): Promise<TrendsData> {
  const [rows, settings] = await Promise.all([
    prisma.ticket.findMany({
      where: filter ? { AND: [{ isValidTicket: true, archivedAt: null }, filter] } : { isValidTicket: true, archivedAt: null },
      select: {
        startDate: true, actualEnd: true, status: true, designPartner: true, issueTopic: true,
        canUserSolve: true, documentationStatus: true, category: true, issueType: true, isOutlier: true,
      },
    }),
    getDashboardSettings(),
  ])
  // The first-reply promise from Settings: every within-promise figure measures against it.
  const promiseDays = settings.firstReplyPromiseDays

  const today = brusselsYmd(now)
  const resolvedPeriod = resolveTrendPeriod(period, now)
  const { current, previous } = resolvedPeriod

  const tickets: T[] = rows.map(r => {
    const startDay = brusselsYmd(r.startDate)
    const endDay = r.actualEnd ? brusselsYmd(r.actualEnd) : null
    const resolved = r.status === 'DONE' || r.status === 'DONE_BY_L2'
    const userCouldSolve = r.canUserSolve === 'YES' || r.canUserSolve === 'PARTIALLY'
    const documented = r.documentationStatus === 'ALREADY_EXISTS'
    const topics = (r.issueTopic ?? '').split(',').map(s => s.trim()).filter(Boolean)
    return {
      startDay,
      endDay,
      startMonth: startDay.slice(0, 7),
      endMonth: endDay ? endDay.slice(0, 7) : null,
      resolved,
      days: resolved && r.actualEnd && !r.isOutlier ? businessDaysSince(r.startDate, r.actualEnd) : null,
      partner: r.designPartner,
      category: r.category ?? null,
      issueType: r.issueType,
      status: r.status,
      escalated: r.status === 'ESCALATED_TO_L2' || r.status === 'DONE_BY_L2',
      userCouldSolve,
      documented,
      avoidable: userCouldSolve && documented,
      docStatus: r.documentationStatus ?? null,
      topics: topics.length ? Array.from(new Set(topics)) : [NO_TOPIC],
    }
  })

  const firstMonth = tickets.reduce((min, t) => (t.startMonth < min ? t.startMonth : min), today).slice(0, 7)

  const received = (r: DayRange) => tickets.filter(t => inRange(t.startDay, r))
  const resolvedIn = (r: DayRange) => tickets.filter(t => t.resolved && t.endDay !== null && inRange(t.endDay, r))

  const firstDay = tickets.reduce((min, t) => (t.startDay < min ? t.startDay : min), today)
  // Compare only with an earlier period the data fully covers. Tickets start in Apr 2025, so e.g.
  // Jan–Dec 2025 is only partly covered and would fake a big growth figure.
  const hasComparison = !!previous?.from && firstDay <= previous.from && received(previous).length > 0
  const prevRange = hasComparison ? previous : null

  /** Evaluate a figure for the current range and (if any) the comparison range. */
  const both = <V,>(fn: (r: DayRange) => V): { cur: V; prev: V | null } => ({ cur: fn(current), prev: prevRange ? fn(prevRange) : null })
  const cmp = (fn: (r: DayRange) => number): Compared => {
    const { cur, prev } = both(fn)
    return { current: cur, previous: prev }
  }
  const cmpRate = (fn: (r: DayRange) => Rate): ComparedRate => {
    const { cur, prev } = both(fn)
    return { current: cur, previous: prev }
  }

  const daysOf = (list: T[]) => list.map(t => t.days).filter((d): d is number => d !== null)
  const within = (list: T[]): Rate => {
    const d = daysOf(list)
    return rate(d.filter(x => x <= promiseDays).length, d.length)
  }

  const point = (m: string): MonthPoint => ({ month: m, label: monthLabel(m), partial: m === today.slice(0, 7) })
  const months = monthsOf(current, now, firstMonth)

  const recCur = received(current)
  const resCur = resolvedIn(current)

  // ── 1. promise ─────────────────────────────────────────────────────────────
  const byCategory = ['CATEGORY_1', 'CATEGORY_2', 'CATEGORY_3'].map(c => {
    const list = resCur.filter(t => t.category === c)
    const d = daysOf(list)
    return {
      category: c,
      label: CATEGORY_LABELS[c],
      resolved: list.length,
      withinPromisePct: within(list).pct,
      medianDays: percentile(d, 50),
    }
  })

  const promise: TrendsData['promise'] = {
    promiseDays,
    withinPromise: cmpRate(r => within(resolvedIn(r))),
    medianDays: cmp0(both(r => percentile(daysOf(resolvedIn(r)), 50))),
    p90Days: cmp0(both(r => percentile(daysOf(resolvedIn(r)), 90))),
    escalated: cmpRate(r => {
      const rec = received(r)
      return rate(rec.filter(t => t.escalated).length, rec.length)
    }),
    l2MedianDays: percentile(daysOf(resCur.filter(t => t.status === 'DONE_BY_L2')), 50),
    monthly: months.map(m => {
      const list = resCur.filter(t => t.endMonth === m)
      return { ...point(m), withinPromisePct: within(list).pct, resolved: list.length }
    }),
    byCategory,
  }

  // ── 2. demand ──────────────────────────────────────────────────────────────
  const perMonth = (r: DayRange): number => {
    const ms = monthsOf(r, now, firstMonth)
    const w = monthWeight(ms, r.to, today)
    return w ? round1(received(r).length / w) : 0
  }
  const openAt = (end: string) =>
    tickets.filter(t => t.startDay <= end && (!t.resolved || (t.endDay !== null && t.endDay > end))).length

  const demand: TrendsData['demand'] = {
    received: cmp(r => received(r).length),
    resolved: cmp(r => resolvedIn(r).length),
    perMonth: cmp(perMonth),
    openNow: tickets.filter(t => (OPEN_STATUSES as readonly string[]).includes(t.status)).length,
    monthly: months.map(m => {
      const end = monthEnd(m) < today ? monthEnd(m) : today
      return {
        ...point(m),
        received: recCur.filter(t => t.startMonth === m).length,
        resolved: resCur.filter(t => t.endMonth === m).length,
        openAtEnd: openAt(end),
      }
    }),
  }

  // ── 3. sources ─────────────────────────────────────────────────────────────
  const recPrev = prevRange ? received(prevRange) : null
  const avoidCount = (list: T[]) => list.filter(t => t.avoidable).length
  const avoidRate = (list: T[]) => pctOf(avoidCount(list), list.length)

  const partnerGroups = [...groupBy(recCur, t => t.partner).entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
  const prevByPartner = recPrev ? groupBy(recPrev, t => t.partner) : null
  const share = (n: number) => (recCur.length ? round1((n / recCur.length) * 100) : 0)

  const partners: PartnerRow[] = partnerGroups.slice(0, 10).map(([partner, list]) => ({
    partner,
    received: { current: list.length, previous: prevByPartner ? (prevByPartner.get(partner)?.length ?? 0) : null },
    sharePct: share(list.length),
    avoidable: avoidCount(list),
    avoidablePct: avoidRate(list),
    withinPromisePct: within(resCur.filter(t => t.partner === partner)).pct,
  }))
  const rest = partnerGroups.slice(10)
  if (rest.length) {
    const names = new Set(rest.map(([p]) => p))
    const restList = rest.flatMap(([, l]) => l)
    partners.push({
      partner: 'Other partners',
      received: {
        current: restList.length,
        previous: recPrev ? recPrev.filter(t => names.has(t.partner)).length : null,
      },
      sharePct: share(restList.length),
      avoidable: avoidCount(restList),
      avoidablePct: avoidRate(restList),
      withinPromisePct: within(resCur.filter(t => names.has(t.partner))).pct,
    })
  }

  const topicMap = (list: T[]) => {
    const m = new Map<string, T[]>()
    for (const t of list) for (const topic of t.topics) (m.get(topic) ?? m.set(topic, []).get(topic)!).push(t)
    return m
  }
  const topicsCur = topicMap(recCur)
  const topicsPrev = recPrev ? topicMap(recPrev) : null
  const topicRow = (topic: string, list: T[]): TopicRow => {
    const pc = [...groupBy(list, t => t.partner).entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0]
    return {
      topic,
      received: { current: list.length, previous: topicsPrev ? (topicsPrev.get(topic)?.length ?? 0) : null },
      sharePct: share(list.length),
      topPartner: pc ? { partner: pc[0], pct: round1((pc[1].length / list.length) * 100) } : null,
      avoidable: avoidCount(list),
      avoidablePct: avoidRate(list),
    }
  }
  const realTopics = [...topicsCur.entries()].filter(([t]) => t !== NO_TOPIC).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
  const topics = realTopics.slice(0, 12).map(([t, l]) => topicRow(t, l))
  const noTopic = topicsCur.get(NO_TOPIC)
  if (noTopic?.length) topics.push(topicRow(NO_TOPIC, noTopic))

  const sources: TrendsData['sources'] = {
    partners,
    topics,
    issueTypes: Object.entries(ISSUE_TYPE_LABELS).map(([type, label]) => ({
      type, label, count: recCur.filter(t => t.issueType === type).length,
    })),
  }

  // ── 4. avoidable ───────────────────────────────────────────────────────────
  const countRate = (pred: (t: T) => boolean) => (r: DayRange): Rate => {
    const rec = received(r)
    return rate(rec.filter(pred).length, rec.length)
  }
  // Doc pages that pay off first: of all topics (not only the listed ones), the most avoidable tickets.
  const docPriorities = realTopics
    .map(([topic, list]) => ({ topic, received: list.length, avoidable: avoidCount(list), avoidablePct: avoidRate(list) }))
    .filter(x => x.avoidable > 0)
    .sort((a, b) => b.avoidable - a.avoidable || b.received - a.received || a.topic.localeCompare(b.topic))
    .slice(0, 2)
    .map(({ topic, avoidable, avoidablePct }) => ({ topic, avoidable, avoidablePct }))

  const avoidable: TrendsData['avoidable'] = {
    userCouldSolve: cmpRate(countRate(t => t.userCouldSolve)),
    alreadyDocumented: cmpRate(countRate(t => t.documented)),
    avoidable: cmpRate(countRate(t => t.avoidable)),
    docsToWrite: recCur.filter(t => t.docStatus === 'WILL_CREATE').length,
    docsWritten: recCur.filter(t => t.docStatus === 'CREATED').length,
    monthly: months.map(m => {
      const list = recCur.filter(t => t.startMonth === m)
      return { ...point(m), avoidablePct: avoidRate(list), received: list.length }
    }),
    docPriorities,
  }

  return {
    generatedAt: now.toISOString(),
    period: resolvedPeriod,
    firstMonth,
    hasComparison,
    promise,
    demand,
    sources,
    avoidable,
  }
}

function groupBy<V>(list: V[], key: (v: V) => string): Map<string, V[]> {
  const m = new Map<string, V[]>()
  for (const v of list) {
    const k = key(v)
    const arr = m.get(k)
    if (arr) arr.push(v)
    else m.set(k, [v])
  }
  return m
}

function cmp0(x: { cur: number | null; prev: number | null }): Compared {
  // Compared.current is a number: an empty period shows 0 (no resolved tickets to measure).
  return { current: x.cur ?? 0, previous: x.prev }
}
