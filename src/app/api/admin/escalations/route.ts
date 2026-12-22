import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { brusselsYmd } from '@/lib/time-frames'

type MonthRow   = { ym: string; count: bigint }
type SubcoRow   = { subcontractor: string; escalated: bigint }
type BucketRow  = { sort_key: number; count: bigint }
type AvgRow     = { avg_days: number | null }

/** Calendar days from start to L2's close, in five buckets (sort key → label). */
const BUCKETS: { sort: number; range: string }[] = [
  { sort: 1, range: '1 day or less' },
  { sort: 2, range: '1–3 days' },
  { sort: 3, range: '3–7 days' },
  { sort: 4, range: '7–14 days' },
  { sort: 5, range: 'Over 14 days' },
]

const EXCLUDED_SUBCO = 'Wyre ( OSC UPDATE )'
/** The "All time" start the dashboard sends (shared.tsx getQuickRange). */
const ALL_TIME_FROM = '2004-01-01'

/** The same subcontractor typed differently ("CYIENT", "Cyient ", "CYIENT  ") shares one key. */
const subcoKey = (raw: string | null) => (raw ?? '').trim().replace(/\s+/g, ' ').toUpperCase()

/** yyyy-mm months from `first` to `last`, inclusive. */
function monthsBetween(first: string, last: string): string[] {
  const out: string[] = []
  let y = Number(first.slice(0, 4))
  let m = Number(first.slice(5, 7))
  const end = Number(last.slice(0, 4)) * 12 + Number(last.slice(5, 7))
  while (y * 12 + m <= end) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m++
    if (m > 12) { m = 1; y++ }
  }
  return out
}

export async function GET(req: NextRequest) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (role !== 'ADMIN' && role !== 'EXTERN_PLUS') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to   = searchParams.get('to')

  const now       = new Date()
  const fromDate  = from ? new Date(from)              : new Date(now.getFullYear(), 0, 1)
  const toDate    = to   ? new Date(to + 'T23:59:59')  : now

  const [
    totalEscalated,
    stillOpen,
    resolvedByL2,
    avgDaysRaw,
    totalInPeriod,
    escalatedByMonth,
    resolvedByMonth,
    subcoEscRaw,
    subcoTotalRaw,
    bucketsRaw,
  ] = await Promise.all([

    // All escalated tickets (open + resolved) that started in the period
    prisma.ticket.count({
      where: { isValidTicket: true, status: { in: ['ESCALATED_TO_L2', 'DONE_BY_L2'] }, startDate: { gte: fromDate, lte: toDate } },
    }),

    // Still waiting on L2
    prisma.ticket.count({
      where: { isValidTicket: true, status: 'ESCALATED_TO_L2', startDate: { gte: fromDate, lte: toDate } },
    }),

    // Resolved by L2
    prisma.ticket.count({
      where: { isValidTicket: true, status: 'DONE_BY_L2', startDate: { gte: fromDate, lte: toDate } },
    }),

    // Avg calendar days from open to close (DONE_BY_L2 only)
    prisma.$queryRaw<AvgRow[]>`
      SELECT ROUND(
        AVG(EXTRACT(EPOCH FROM ("actualEnd" - "startDate")) / 86400.0)::numeric, 1
      )::float AS avg_days
      FROM "Ticket"
      WHERE "isValidTicket" = true
        AND status        = 'DONE_BY_L2'
        AND "actualEnd"  IS NOT NULL
        AND "startDate"  >= ${fromDate}
        AND "startDate"  <= ${toDate}
    `,

    // Total valid tickets in period (for escalation rate)
    prisma.ticket.count({
      where: { isValidTicket: true, archivedAt: null, startDate: { gte: fromDate, lte: toDate } },
    }),

    // Escalated per month: escalated tickets by the month they started
    prisma.$queryRaw<MonthRow[]>`
      SELECT TO_CHAR(DATE_TRUNC('month', "startDate"), 'YYYY-MM') AS ym, COUNT(*) AS count
      FROM "Ticket"
      WHERE "isValidTicket" = true
        AND status::text IN ('ESCALATED_TO_L2', 'DONE_BY_L2')
        AND "startDate" >= ${fromDate}
        AND "startDate" <= ${toDate}
      GROUP BY ym
    `,

    // Resolved by L2 per month: by the month L2 closed the ticket (a flow, not the share of a month's intake)
    prisma.$queryRaw<MonthRow[]>`
      SELECT TO_CHAR(DATE_TRUNC('month', "actualEnd"), 'YYYY-MM') AS ym, COUNT(*) AS count
      FROM "Ticket"
      WHERE "isValidTicket" = true
        AND status = 'DONE_BY_L2'
        AND "actualEnd" >= ${fromDate}
        AND "actualEnd" <= ${toDate}
      GROUP BY ym
    `,

    // Escalations per subcontractor (raw spelling)
    prisma.$queryRaw<SubcoRow[]>`
      SELECT subcontractor, COUNT(*) AS escalated
      FROM "Ticket"
      WHERE "isValidTicket" = true
        AND status::text IN ('ESCALATED_TO_L2', 'DONE_BY_L2')
        AND "startDate" >= ${fromDate}
        AND "startDate" <= ${toDate}
        AND subcontractor != ${EXCLUDED_SUBCO}
      GROUP BY subcontractor
    `,

    // Total tickets per subcontractor in period (to compute escalation %)
    prisma.ticket.groupBy({
      by: ['subcontractor'],
      where: { isValidTicket: true, archivedAt: null, startDate: { gte: fromDate, lte: toDate }, subcontractor: { not: EXCLUDED_SUBCO } },
      _count: true,
    }),

    // Resolution time buckets (closed escalations with a known close date)
    prisma.$queryRaw<BucketRow[]>`
      SELECT
        CASE
          WHEN EXTRACT(EPOCH FROM ("actualEnd" - "startDate")) / 86400 <= 1  THEN 1
          WHEN EXTRACT(EPOCH FROM ("actualEnd" - "startDate")) / 86400 <= 3  THEN 2
          WHEN EXTRACT(EPOCH FROM ("actualEnd" - "startDate")) / 86400 <= 7  THEN 3
          WHEN EXTRACT(EPOCH FROM ("actualEnd" - "startDate")) / 86400 <= 14 THEN 4
          ELSE 5
        END                   AS sort_key,
        COUNT(*)              AS count
      FROM "Ticket"
      WHERE "isValidTicket" = true
        AND status       = 'DONE_BY_L2'
        AND "actualEnd" IS NOT NULL
        AND "startDate" >= ${fromDate}
        AND "startDate" <= ${toDate}
      GROUP BY sort_key
    `,
  ])

  // ── Months: every month from the first with data (or the period start) to the period end ──
  const escMap = new Map(escalatedByMonth.map(r => [r.ym, Number(r.count)]))
  const resMap = new Map(resolvedByMonth.map(r => [r.ym, Number(r.count)]))
  const today = brusselsYmd(now)
  const lastYm = (to && to < today ? to : today).slice(0, 7)
  const withData = [...escMap.keys(), ...resMap.keys()].sort()
  // "All time" (from 2004) starts at the first month with data; any other period at its own first month.
  const firstYm = from && from > ALL_TIME_FROM ? from.slice(0, 7) : withData[0]
  const monthly = firstYm
    ? monthsBetween(firstYm, lastYm).map(ym => ({
        month: ym,
        escalated: escMap.get(ym) ?? 0,
        resolved: resMap.get(ym) ?? 0,
        partial: ym === today.slice(0, 7),
      }))
    : []

  // ── Subcontractors: spellings of one name merged; the variants are kept for the ticket-list link ──
  interface Group { variants: Map<string, number>; escalated: number; total: number }
  const groups = new Map<string, Group>()
  const groupOf = (raw: string) => {
    const key = subcoKey(raw)
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { variants: new Map(), escalated: 0, total: 0 }))
    return g
  }
  for (const r of subcoTotalRaw) {
    const g = groupOf(r.subcontractor)
    g.total += r._count
    g.variants.set(r.subcontractor, (g.variants.get(r.subcontractor) ?? 0) + r._count)
  }
  for (const r of subcoEscRaw) {
    const g = groupOf(r.subcontractor)
    g.escalated += Number(r.escalated)
    if (!g.variants.has(r.subcontractor)) g.variants.set(r.subcontractor, 0)
  }
  const duplicateSubcontractors: { name: string; spellings: number }[] = []
  const bySubcontractor = [...groups.values()]
    .filter(g => g.escalated > 0)
    .map(g => {
      const variants = [...g.variants.keys()]
      // The spelling used most often names the row.
      const main = [...g.variants].sort((a, b) => b[1] - a[1])[0][0]
      const name = main.trim() || '(Blank)'
      if (variants.length > 1) duplicateSubcontractors.push({ name, spellings: variants.length })
      const total = Math.max(g.total, g.escalated)
      return {
        name,
        variants,
        escalated: g.escalated,
        total,
        pct: total ? Math.round(g.escalated / total * 100) : 100,
      }
    })
    .sort((a, b) => b.escalated - a.escalated || a.name.localeCompare(b.name))

  const escalationRate = totalInPeriod
    ? Math.round(totalEscalated / totalInPeriod * 1000) / 10
    : 0

  const bucketMap = new Map(bucketsRaw.map(r => [Number(r.sort_key), Number(r.count)]))

  return NextResponse.json({
    kpis: {
      totalEscalated,
      stillOpen,
      resolvedByL2,
      avgDaysToClose: avgDaysRaw[0]?.avg_days ?? 0,
      escalationRate,
      totalInPeriod,
    },
    monthly,
    bySubcontractor,
    duplicateSubcontractors: duplicateSubcontractors.sort((a, b) => a.name.localeCompare(b.name)),
    resolutionBuckets: BUCKETS.map(b => ({ ...b, count: bucketMap.get(b.sort) ?? 0 })),
  })
}
