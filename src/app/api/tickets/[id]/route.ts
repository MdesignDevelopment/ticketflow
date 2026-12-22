import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { isOnHoldReason } from '@/lib/on-hold-reasons'
import { isEscalationReason } from '@/lib/escalation-reasons'
import { applyTicketChangeHooks } from '@/lib/escalation/actions.server'
import { GATE_MESSAGE, isDirectEscalation } from '@/lib/escalation/gate'
import { canReopen } from '@/lib/reopen-window'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { notifyAssignments, clearUnreadFor } from '@/lib/notifications.server'
import { canManageCoEngineers, idsForHistory, isSolvedStatus, parseCoEngineerIds } from '@/lib/co-engineers'
import { assignmentBlock } from '@/lib/availability.server'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      engineer: { select: { id: true, name: true, email: true } },
      coEngineers: { select: { id: true, name: true } },
      solvedBy: { select: { id: true, name: true } },
      solution: { select: { id: true, title: true, description: true, category: true } },
      attachments: true,
    },
  })

  if (!ticket) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(ticket)
}

const HISTORY_TRACKED = [
  'status', 'engineerId', 'designPartner', 'subcontractor',
  'actualEnd', 'estimatedEnd', 'archivedAt',
  'startDate', 'category', 'ticketNumber',
  // lastReminderAt is recorded by POST /reminder; PATCH only ever clears it, which isn't worth a history row.
  'onHoldReason', 'escalationReason',
  'helpRequestedAt', 'solvedById',
] as const

export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json()
  const user = session.user as { id?: string; role?: string }

  // Whitelist updatable fields
  const allowed = [
    'ticketNumber', 'startDate', 'estimatedEnd', 'actualEnd', 'category',
    'issueType', 'urgency', 'status', 'popZone', 'designPartner', 'subcontractor',
    'description', 'canUserSolve', 'documentationStatus', 'solutionId',
    'engineerId', 'isValidTicket', 'isOutlier',
    'issueTopic', 'solutionTopic', 'archivedAt', 'onHoldReason', 'escalationReason',
  ]

  const data: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) {
      if ((key === 'startDate' || key === 'estimatedEnd' || key === 'actualEnd') && body[key]) {
        data[key] = new Date(body[key])
      } else if (key === 'solutionId') {
        data[key] = body[key] || null
      } else {
        data[key] = body[key]
      }
    }
  }

  // A ticket reaches L2 only through an approved escalation request, never by a direct status change.
  if (data.status === 'ESCALATED_TO_L2') {
    const existing = await prisma.ticket.findUnique({ where: { id }, select: { status: true } })
    if (isDirectEscalation(existing?.status ?? null, data.status as string)) {
      return NextResponse.json({ error: GATE_MESSAGE }, { status: 400 })
    }
  }

  // On-hold reason rules, based on the current status and the status after this update
  if ('onHoldReason' in data && data.onHoldReason != null && !isOnHoldReason(data.onHoldReason)) {
    return NextResponse.json({ error: 'Unknown on-hold reason.' }, { status: 400 })
  }
  if ('status' in data || 'onHoldReason' in data) {
    const current = await prisma.ticket.findUnique({ where: { id }, select: { status: true } })
    if (current) {
      const resultingStatus = (data.status ?? current.status) as string
      const entering = resultingStatus === 'ON_HOLD' && current.status !== 'ON_HOLD'
      if (resultingStatus === 'ON_HOLD') {
        if ((entering || 'onHoldReason' in data) && !isOnHoldReason(data.onHoldReason)) {
          return NextResponse.json({ error: 'Choose why the ticket is on hold.' }, { status: 400 })
        }
        if (entering) {
          data.onHoldAt = new Date()
          data.lastReminderAt = null
        }
      } else {
        delete data.onHoldReason
        if ('status' in data) {
          data.onHoldAt = null
          data.onHoldReason = null
          data.lastReminderAt = null
        }
      }
    }
  }

  // Escalation reason, reopen window and solved time, based on the current status and the status after this update
  if ('escalationReason' in data && data.escalationReason === '') data.escalationReason = null
  if ('escalationReason' in data && data.escalationReason != null && !isEscalationReason(data.escalationReason)) {
    return NextResponse.json({ error: 'Unknown escalation reason.' }, { status: 400 })
  }
  if ('status' in data) {
    const current = await prisma.ticket.findUnique({
      where: { id },
      select: { status: true, escalationReason: true, solvedAt: true, actualEnd: true },
    })
    if (current && data.status !== current.status) {
      const isSolved = (s: unknown) => s === 'DONE' || s === 'DONE_BY_L2'
      if (data.status === 'ESCALATED_TO_L2') {
        const reason = data.escalationReason ?? current.escalationReason
        if (!isEscalationReason(reason)) {
          return NextResponse.json({ error: 'Choose why the ticket is escalated to L2.' }, { status: 400 })
        }
      }
      if (data.status === 'REOPENED') {
        const settings = await getDashboardSettings()
        const result = canReopen(current, new Date(), settings.reopenWindowDays)
        if (!result.ok) {
          const error = result.reason === 'window-ended' && result.endedOn
            ? `Reopen window ended on ${formatWeekdayDayMonth(result.endedOn)}: log a new ticket.`
            : result.reason === 'no-solved-date'
              ? 'This ticket has no solved date, so it cannot be reopened: log a new ticket.'
              : 'Only a solved ticket can be reopened.'
          return NextResponse.json({ error }, { status: 400 })
        }
        data.reopenCount = { increment: 1 }
        data.actualEnd = null
      }
      // Only when it becomes solved: switching Done <-> Done by L2 must not restart the reopen window (nor move the credit).
      if (isSolved(data.status) && !isSolved(current.status)) {
        data.solvedAt = new Date()
        data.solvedById = user.id ?? null
      }
    }
  }

  // Assigned time restarts whenever the ticket moves to a different engineer
  if (typeof data.engineerId === 'string') {
    const current = await prisma.ticket.findUnique({ where: { id }, select: { engineerId: true } })
    if (current && current.engineerId !== data.engineerId) data.assignedAt = new Date()
  }

  // Co-engineers and the help request. Admins and the owner manage them; a co-engineer joins or withdraws through /join.
  let coChange: { before: string[]; after: string[] } | null = null
  let ownerChange: { from: string; to: string } | null = null
  const wantsCo = 'coEngineerIds' in body
  const wantsHelp = 'helpRequested' in body
  if (wantsCo || wantsHelp || typeof data.engineerId === 'string' || 'status' in data) {
    const current = await prisma.ticket.findUnique({
      where: { id },
      select: { engineerId: true, status: true, helpRequestedAt: true, coEngineers: { select: { id: true } } },
    })
    if (!current) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
    if ((wantsCo || wantsHelp) && !canManageCoEngineers(user, current)) {
      return NextResponse.json({ error: "Only an admin or the ticket's owner can change who works on it." }, { status: 403 })
    }
    const before = current.coEngineers.map(c => c.id)
    const owner = typeof data.engineerId === 'string' ? data.engineerId : current.engineerId
    if (owner !== current.engineerId) ownerChange = { from: current.engineerId, to: owner }
    let after = before
    if (wantsCo) {
      const ids = parseCoEngineerIds(body.coEngineerIds, owner)
      if (!ids) return NextResponse.json({ error: 'Co-engineers must be a list of users.' }, { status: 400 })
      const added = ids.filter(i => !before.includes(i))
      if (added.length > 0) {
        const valid = await prisma.user.count({ where: { id: { in: added }, active: true, role: { in: ['ADMIN', 'ENGINEER'] } } })
        if (valid !== added.length) return NextResponse.json({ error: 'Co-engineers must be active engineers.' }, { status: 400 })
      }
      after = ids
    }
    // Someone made owner is no longer a co-engineer.
    after = after.filter(i => i !== owner)
    const added = after.filter(i => !before.includes(i))
    // Nobody can be made owner or co-engineer on days they're away; existing tickets keep their people.
    const away = await assignmentBlock([...(ownerChange ? [owner] : []), ...added], user.id)
    if (away) return NextResponse.json({ error: away }, { status: 400 })
    if (added.length > 0 || after.length !== before.length) {
      data.coEngineers = { set: after.map(userId => ({ id: userId })) }
      coChange = { before, after }
    }

    const resultingStatus = String(data.status ?? current.status)
    if (wantsHelp && body.helpRequested === true) {
      if (isSolvedStatus(resultingStatus)) return NextResponse.json({ error: "A solved ticket can't ask for help." }, { status: 400 })
      if (!current.helpRequestedAt) data.helpRequestedAt = new Date()
    } else if (current.helpRequestedAt && (wantsHelp || added.length > 0 || isSolvedStatus(resultingStatus))) {
      // Withdrawn, answered (someone was added) or no longer needed (solved).
      data.helpRequestedAt = null
    }
  }

  // Snapshot current values for history tracking
  const trackedUpdates = HISTORY_TRACKED.filter(f => f in data)
  let snapshot: Record<string, unknown> | null = null
  if (trackedUpdates.length > 0) {
    snapshot = await prisma.ticket.findUnique({
      where: { id },
      select: Object.fromEntries(trackedUpdates.map(f => [f, true])) as Record<string, true>,
    }) as Record<string, unknown> | null
  }

  if (data.status === 'DONE' || data.status === 'DONE_BY_L2') {
    const current = await prisma.ticket.findUnique({ where: { id }, select: { issueTopic: true, actualEnd: true, documentationStatus: true } })
    const issueTopic = (data.issueTopic ?? current?.issueTopic) as string | null
    const actualEnd = data.actualEnd ?? current?.actualEnd
    const docStatus = (data.documentationStatus ?? current?.documentationStatus) as string | null
    if (!issueTopic) return NextResponse.json({ error: 'Issue Topic is required when status is Done.' }, { status: 400 })
    if (!actualEnd) return NextResponse.json({ error: 'Actual End date is required when status is Done.' }, { status: 400 })
    if (!docStatus || docStatus === 'UNKNOWN') return NextResponse.json({ error: 'Documentation Status is required when status is Done.' }, { status: 400 })
  }

  if (data.status === 'ON_HOLD') {
    const current = await prisma.ticket.findUnique({ where: { id }, select: { description: true } })
    const description = (data.description ?? current?.description) as string | null
    if (!description?.trim()) return NextResponse.json({ error: 'Description is required to justify why the ticket is On Hold.' }, { status: 400 })
  }

  if (data.status === 'ESCALATED_TO_L2') {
    const description = data.description as string | undefined
    const existing = description == null
      ? (await prisma.ticket.findUnique({ where: { id }, select: { description: true } }))?.description
      : description
    if (!existing?.includes('atlassian.net')) {
      return NextResponse.json({ error: 'A Jira ticket link (atlassian.net) is required in the description when escalating to L2.' }, { status: 400 })
    }
  }

  if ('documentationIds' in body) {
    const ids: string[] = Array.isArray(body.documentationIds)
      ? body.documentationIds
      : String(body.documentationIds).split(',').map((s: string) => s.trim()).filter(Boolean)
    ;(data as any).documentations = { set: ids.map(id => ({ id })) }
  }

  try {
    // A status or archive change also settles the ticket's latest escalation request, in the same transaction.
    const prevStatus = (snapshot?.status as string | undefined) ?? null
    const archiving = snapshot != null && 'archivedAt' in data && data.archivedAt != null && snapshot.archivedAt == null
    const statusChanged = 'status' in data && prevStatus != null && data.status !== prevStatus
    const ticket = await prisma.$transaction(async tx => {
      const updated = await tx.ticket.update({
        where: { id },
        data,
        include: {
          engineer: { select: { id: true, name: true } },
          coEngineers: { select: { id: true, name: true } },
          solution: { select: { id: true, title: true } },
          documentations: { select: { id: true, title: true } },
        },
      })
      if (statusChanged || archiving) {
        await applyTicketChangeHooks(tx, id, prevStatus ?? String(updated.status), String(data.status ?? updated.status), archiving)
      }
      return updated
    })

    if (coChange) {
      await prisma.ticketHistory.create({
        data: { ticketId: id, userId: user.id ?? null, field: 'coEngineers', oldValue: idsForHistory(coChange.before), newValue: idsForHistory(coChange.after) },
      })
    }

    // Bell notifications for whoever was just given the ticket; a failure here must not fail the saved update.
    if (coChange || ownerChange) {
      const added = coChange ? coChange.after.filter(i => !coChange!.before.includes(i)) : []
      const removed = coChange ? coChange.before.filter(i => !coChange!.after.includes(i)) : []
      await Promise.all([
        notifyAssignments({ ticketId: id, actorId: user.id, owner: ownerChange?.to, coEngineersAdded: added }),
        clearUnreadFor(id, [...removed, ...(ownerChange ? [ownerChange.from] : [])]),
      ]).catch(err => console.error('Assignment notifications failed', err))
    }

    // Write history records for changed tracked fields
    if (snapshot && trackedUpdates.length > 0) {
      const userId = user.id ?? null
      const toStr = (v: unknown): string | null =>
        v == null ? null : String(v instanceof Date ? v.toISOString() : v)
      const records = trackedUpdates
        .map(field => {
          const oldValue = toStr(snapshot![field])
          const newValue = toStr(data[field])
          return oldValue !== newValue ? { ticketId: id, userId, field, oldValue, newValue } : null
        })
        .filter((r): r is NonNullable<typeof r> => r !== null)
      if (records.length > 0) {
        await prisma.ticketHistory.createMany({ data: records })
      }
    }

    return NextResponse.json(ticket)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    if (msg.includes('Record to update not found')) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
    }
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = (session.user as any)?.role
  if (role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id } = await params

  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { archivedAt: true } })
  if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  if (!ticket.archivedAt) return NextResponse.json({ error: 'Ticket must be archived before permanent deletion.' }, { status: 400 })
  // Requests and their verdicts feed the credibility score: deleting the ticket would delete them with it.
  if ((await prisma.escalationRequest.count({ where: { ticketId: id } })) > 0) {
    return NextResponse.json({ error: "This ticket has L2 requests on record, so it can't be deleted. Keep it archived." }, { status: 409 })
  }

  try {
    await prisma.ticket.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete ticket' }, { status: 500 })
  }
}
