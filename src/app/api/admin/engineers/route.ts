import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { CREDITED_ENGINEER_SQL } from '@/lib/co-engineers'

type EngineerRow = {
  engineer_id: string
  engineer_name: string
  engineer_email: string
  is_engineer: boolean
  total: bigint
  done: bigint
  escalated: bigint
  waiting_l2: bigint
  on_hold: bigint
  ongoing: bigint
  not_started: bigint
  cat1: bigint
  cat2: bigint
  cat3: bigint
  days_sum: number | null
  days_n: bigint
}

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * Per-person ticket figures for tickets started in the period (internal dashboard › Engineers, and the
 * General tab's summary). Engineers are the accounts with an engineer prefix; any other account holding
 * tickets (the Admin account, say) is returned under `others` and left out of every team figure.
 * Team figures are weighted by tickets: done and escalated over all tickets, days over all resolved tickets.
 * A solved ticket counts for whoever marked it solved, an open one for its owner (see src/lib/co-engineers.ts).
 */
export async function GET(req: NextRequest) {
  const session = await auth()
  const role = (session?.user as any)?.role
  if (role !== 'ADMIN' && role !== 'EXTERN_PLUS') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to   = searchParams.get('to')

  const now      = new Date()
  const fromDate = from ? new Date(from)             : new Date(now.getFullYear(), 0, 1)
  const toDate   = to   ? new Date(to + 'T23:59:59') : now

  const engRaw = await prisma.$queryRaw<EngineerRow[]>`
    SELECT
      u.id             AS engineer_id,
      u.name           AS engineer_name,
      u.email          AS engineer_email,
      (u."engineerPrefix" IS NOT NULL) AS is_engineer,
      COUNT(*)::bigint AS total,
      SUM(CASE WHEN t.status::text IN ('DONE','DONE_BY_L2')            THEN 1 ELSE 0 END)::bigint AS done,
      SUM(CASE WHEN t.status::text IN ('ESCALATED_TO_L2','DONE_BY_L2') THEN 1 ELSE 0 END)::bigint AS escalated,
      SUM(CASE WHEN t.status = 'ESCALATED_TO_L2'                       THEN 1 ELSE 0 END)::bigint AS waiting_l2,
      SUM(CASE WHEN t.status = 'ON_HOLD'                               THEN 1 ELSE 0 END)::bigint AS on_hold,
      SUM(CASE WHEN t.status = 'IN_PROGRESS'                           THEN 1 ELSE 0 END)::bigint AS ongoing,
      SUM(CASE WHEN t.status = 'NOT_YET_STARTED'                       THEN 1 ELSE 0 END)::bigint AS not_started,
      SUM(CASE WHEN t.category = 'CATEGORY_1' THEN 1 ELSE 0 END)::bigint AS cat1,
      SUM(CASE WHEN t.category = 'CATEGORY_2' THEN 1 ELSE 0 END)::bigint AS cat2,
      SUM(CASE WHEN t.category = 'CATEGORY_3' THEN 1 ELSE 0 END)::bigint AS cat3,
      SUM(
        CASE WHEN t.status::text IN ('DONE','DONE_BY_L2') AND t."actualEnd" IS NOT NULL
          THEN EXTRACT(EPOCH FROM (t."actualEnd" - t."startDate")) / 86400.0
        END
      )::float AS days_sum,
      SUM(CASE WHEN t.status::text IN ('DONE','DONE_BY_L2') AND t."actualEnd" IS NOT NULL THEN 1 ELSE 0 END)::bigint AS days_n
    FROM "User" u
    INNER JOIN "Ticket" t ON ${CREDITED_ENGINEER_SQL} = u.id
    WHERE t."isValidTicket" = true
      AND t."archivedAt"   IS NULL
      AND t."startDate"    >= ${fromDate}
      AND t."startDate"    <= ${toDate}
      AND u.id            != 'cmpwm2jzy0003ms33q8t7tqao'
    GROUP BY u.id, u.name, u.email, u."engineerPrefix"
    ORDER BY total DESC, u.name ASC
  `

  // E-mail addresses only for ADMIN (the knowledge-session link); EXTERN_PLUS reads this route too.
  const withEmail = role === 'ADMIN'
  const people = engRaw.map(r => {
    const total     = Number(r.total)
    const done      = Number(r.done)
    const escalated = Number(r.escalated)
    const resolvedWithDays = Number(r.days_n)
    return {
      isEngineer:    r.is_engineer,
      daysSum:       r.days_sum ?? 0,
      stat: {
        id:            r.engineer_id,
        name:          r.engineer_name,
        ...(withEmail ? { email: r.engineer_email } : {}),
        total,
        done,
        open:          total - done,
        donePct:       total ? Math.round(done      / total * 100) : 0,
        escalated,
        escalationPct: total ? Math.round(escalated / total * 100) : 0,
        avgDays:       resolvedWithDays ? round1((r.days_sum ?? 0) / resolvedWithDays) : 0,
        resolvedWithDays,
        cat1:          Number(r.cat1),
        cat2:          Number(r.cat2),
        cat3:          Number(r.cat3),
        onHold:        Number(r.on_hold),
        ongoing:       Number(r.ongoing),
        notStarted:    Number(r.not_started),
        waitingL2:     Number(r.waiting_l2),
      },
    }
  })

  const engineers  = people.filter(p => p.isEngineer)
  const byEngineer = engineers.map(p => p.stat)
  const others     = people.filter(p => !p.isEngineer).map(p => p.stat)

  const n         = byEngineer.length
  const total     = byEngineer.reduce((s, e) => s + e.total, 0)
  const done      = byEngineer.reduce((s, e) => s + e.done, 0)
  const escalated = byEngineer.reduce((s, e) => s + e.escalated, 0)
  const daysN     = byEngineer.reduce((s, e) => s + e.resolvedWithDays, 0)
  const daysSum   = engineers.reduce((s, p) => s + p.daysSum, 0)

  const team = {
    engineers:     n,
    total,
    done,
    open:          total - done,
    escalated,
    donePct:       total ? round1(done / total * 100) : 0,
    escalationPct: total ? round1(escalated / total * 100) : 0,
    avgDays:       daysN ? round1(daysSum / daysN) : 0,
  }

  const topByVolume     = byEngineer[0] ?? null
  const topByCompletion = [...byEngineer]
    .filter(e => e.total >= 5)
    .sort((a, b) => b.donePct - a.donePct)[0] ?? null

  return NextResponse.json({
    // The General tab's summary reads these.
    kpis: {
      activeEngineers:       n,
      avgTicketsPerEngineer: n > 0 ? Math.round(total / n) : 0,
      topByVolume:           topByVolume?.name     ?? '—',
      topByVolumeCount:      topByVolume?.total    ?? 0,
      topByCompletion:       topByCompletion?.name ?? '—',
      topCompletionPct:      topByCompletion?.donePct ?? 0,
      teamAvgDays:           team.avgDays,
      teamAvgDonePct:        Math.round(team.donePct),
      teamAvgEscPct:         Math.round(team.escalationPct),
    },
    team,
    byEngineer,
    others,
  })
}
