import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { isYmd } from '@/lib/time-frames'
import { brusselsEndOfDay, brusselsStartOfDay } from '@/lib/be-calendar'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { toScoredRequest } from '@/lib/escalation/request'
import { buildQuality, type QualityRequest, type QualityResponse } from '@/app/(app)/admin/internal-dashboard/quality/build'

/** Escalation quality for the internal dashboard. ADMIN only: it carries credibility scores and verdicts. */
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // The middleware lets EXTERN_PLUS reach /api/admin/*, so check the role here.
  if ((session.user as { role?: string }).role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  if (!isYmd(from) || !isYmd(to) || Number.isNaN(Date.parse(`${from}T00:00:00Z`)) || Number.isNaN(Date.parse(`${to}T00:00:00Z`)) || from > to) {
    return NextResponse.json({ error: 'from and to must be yyyy-mm-dd, from <= to' }, { status: 400 })
  }

  try {
    const now = new Date()
    // All requests ever: credibility uses all-time data; buildQuality keeps the period for the counts.
    const [rows, settings] = await Promise.all([
      prisma.escalationRequest.findMany({
        select: {
          id: true, ticketId: true, requestedById: true, createdAt: true, selfApproved: true, state: true, contestedAt: true,
          reason: true, route: true, suggestedRoute: true, late: true, autoWithdrawn: true,
          verdicts: { select: { verdict: true, source: true, weight: true, byId: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        },
      }),
      getDashboardSettings(),
    ])
    const requests: QualityRequest[] = rows.map(row => ({
      ...toScoredRequest(row),
      entries: row.verdicts.map(v => ({ verdict: v.verdict, source: v.source, weight: v.weight, byId: v.byId, createdAt: v.createdAt })),
      ticketId: row.ticketId,
      reason: row.reason,
      route: row.route,
      suggestedRoute: row.suggestedRoute,
      late: row.late,
      autoWithdrawn: row.autoWithdrawn,
    }))

    const requesterIds = [...new Set(rows.map(r => r.requestedById))]
    const reviewerIds = [...new Set(rows.flatMap(r => r.verdicts.map(v => v.byId)).filter((id): id is string => !!id))]
    const people = await prisma.user.findMany({
      where: { id: { in: [...new Set([...requesterIds, ...reviewerIds])] } },
      select: { id: true, name: true, role: true, active: true },
    })

    const data = buildQuality({
      requests,
      users: people.filter(p => p.role === 'ENGINEER' && p.active && requesterIds.includes(p.id)).map(({ id, name }) => ({ id, name })),
      names: Object.fromEntries(people.map(p => [p.id, p.name])),
      now,
      from: brusselsStartOfDay(from),
      to: brusselsEndOfDay(to),
      overdueHours: settings.escOverdueHours,
      startHour: settings.escDayStartHour,
      endHour: settings.escDayEndHour,
    })
    return NextResponse.json({ ...data, calibrating: settings.escEnforceRouting === 0 } satisfies QualityResponse)
  } catch (e) {
    console.error('escalation quality failed', e)
    return NextResponse.json({ error: 'Could not load escalation quality' }, { status: 500 })
  }
}
