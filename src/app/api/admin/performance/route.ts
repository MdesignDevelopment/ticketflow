import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { brusselsYmd } from '@/lib/time-frames'
import { businessDaysSince } from '@/lib/business-days'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import type { PerfCategory, PerfWeek } from '@/app/(app)/admin/internal-dashboard/types'

const CATEGORIES = ['CATEGORY_1', 'CATEGORY_2', 'CATEGORY_3'] as const
const LABELS: Record<string, string> = { CATEGORY_1: 'Category 1', CATEGORY_2: 'Category 2', CATEGORY_3: 'Category 3' }
const DAY = 86_400_000

const round1 = (n: number) => Math.round(n * 10) / 10
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : 0)
function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : round1((s[mid - 1] + s[mid]) / 2)
}

// ─── ISO weeks on yyyy-mm-dd days (Brussels calendar days, computed in UTC) ──────
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
const ymdOf = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (ymd: string, n: number) => ymdOf(new Date(utc(ymd).getTime() + n * DAY))
const mondayOf = (ymd: string) => addDays(ymd, -((utc(ymd).getUTCDay() + 6) % 7))
function isoWeek(ymd: string): { year: number; week: number } {
  const thursday = utc(addDays(mondayOf(ymd), 3))
  const year = thursday.getUTCFullYear()
  return { year, week: Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / DAY / 7) + 1 }
}

export async function GET(req: NextRequest) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (role !== 'ADMIN' && role !== 'EXTERN_PLUS') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to = searchParams.get('to')

  const now = new Date()
  const fromDate = from ? new Date(from) : new Date(now.getFullYear(), 0, 1)
  const toDate = to ? new Date(to + 'T23:59:59') : now
  const today = brusselsYmd(now)
  const fromYmd = from ?? brusselsYmd(fromDate)
  const toYmd = (to ?? today) < today ? (to ?? today) : today

  const [tickets, settings] = await Promise.all([
    prisma.ticket.findMany({
      where: { isValidTicket: true, archivedAt: null, startDate: { gte: fromDate, lte: toDate } },
      select: { startDate: true, actualEnd: true, category: true, status: true, isOutlier: true },
    }),
    getDashboardSettings(),
  ])
  const promiseDays = settings.firstReplyPromiseDays

  // ── Weeks: every ISO week from the first ticket (or the period start) to the period end, empty ones included ──
  const startDays = tickets.map(t => brusselsYmd(t.startDate))
  const firstDay = startDays.reduce((min, d) => (d < min ? d : min), toYmd)
  const weekStart = mondayOf(firstDay > fromYmd ? firstDay : fromYmd)
  const weekIndex = new Map<string, number>()
  const weeks: PerfWeek[] = []
  for (let monday = weekStart; monday <= toYmd; monday = addDays(monday, 7)) {
    const { year, week } = isoWeek(monday)
    weekIndex.set(monday, weeks.length)
    weeks.push({
      year, week, label: `W${week}`, monday,
      cat1: 0, cat2: 0, cat3: 0, other: 0, total: 0,
      // Cut by the period on either side, or still running.
      partial: monday < fromYmd || addDays(monday, 6) > toYmd,
    })
  }
  tickets.forEach((t, i) => {
    const w = weeks[weekIndex.get(mondayOf(startDays[i])) ?? -1]
    if (!w) return
    if (t.category === 'CATEGORY_1') w.cat1++
    else if (t.category === 'CATEGORY_2') w.cat2++
    else if (t.category === 'CATEGORY_3') w.cat3++
    else w.other++
    w.total++
  })

  // ── Per category: received, closed, average calendar days, median business days, within promise ──
  const closed = tickets.filter(t => (t.status === 'DONE' || t.status === 'DONE_BY_L2') && t.actualEnd)
  const calendarDays = (t: (typeof tickets)[number]) => Math.max(0, (t.actualEnd!.getTime() - t.startDate.getTime()) / DAY)
  const categoryRow = (category: string | null, label: string): PerfCategory => {
    const received = tickets.filter(t => (category ? t.category === category : !t.category)).length
    const done = closed.filter(t => (category ? t.category === category : !t.category))
    // Business days leave out outliers, as on the Trends page.
    const business = done.filter(t => !t.isOutlier).map(t => businessDaysSince(t.startDate, t.actualEnd!))
    return {
      category, label, tickets: received, closed: done.length,
      avgDays: avg(done.map(calendarDays)),
      medianBusinessDays: median(business),
      withinPromisePct: business.length ? round1((business.filter(d => d <= promiseDays).length / business.length) * 100) : null,
    }
  }
  const byCategory = [
    ...CATEGORIES.map(c => categoryRow(c, LABELS[c])),
    ...(tickets.some(t => !t.category) ? [categoryRow(null, 'No category')] : []),
  ]

  const count = (c: string) => byCategory.find(r => r.category === c)
  const totalTickets = tickets.length
  const calendarWeeks = Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / (7 * DAY)))

  return NextResponse.json({
    kpis: {
      totalTickets,
      avgTicketsPerWeek: round1(totalTickets / calendarWeeks),
      avgDaysToClose: avg(closed.map(calendarDays)),
      cat1Count: count('CATEGORY_1')?.tickets ?? 0,
      cat2Count: count('CATEGORY_2')?.tickets ?? 0,
      cat3Count: count('CATEGORY_3')?.tickets ?? 0,
      cat1AvgDays: count('CATEGORY_1')?.avgDays ?? 0,
      cat2AvgDays: count('CATEGORY_2')?.avgDays ?? 0,
      cat3AvgDays: count('CATEGORY_3')?.avgDays ?? 0,
    },
    byWeek: weeks.map(({ label, week, year, cat1, cat2, cat3, total }) => ({ label, week, year, cat1, cat2, cat3, total })),
    weeks,
    byCategory,
    promiseDays,
  })
}
