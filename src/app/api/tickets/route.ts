import { NextRequest, NextResponse } from 'next/server'
import { notifyAssignments } from '@/lib/notifications.server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { isOnHoldReason } from '@/lib/on-hold-reasons'
import { isEscalationReason } from '@/lib/escalation-reasons'
import { GATE_MESSAGE, isDirectEscalation } from '@/lib/escalation/gate'
import { assignmentBlock } from '@/lib/availability.server'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = req.nextUrl
  const q = searchParams.get('q')
  const status = searchParams.get('status')
  const partner = searchParams.get('partner')
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1'))
  const perPage = Math.min(100, Math.max(1, parseInt(searchParams.get('perPage') ?? '30')))
  const skip = (page - 1) * perPage

  const where: Record<string, unknown> = { isValidTicket: true, archivedAt: null }

  if (q) {
    where.OR = [
      { ticketNumber: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { designPartner: { contains: q, mode: 'insensitive' } },
      { popZone: { contains: q, mode: 'insensitive' } },
      { issueTopic: { contains: q, mode: 'insensitive' } },
    ]
  }
  if (status) where.status = status
  if (partner) where.designPartner = partner

  const [tickets, total] = await Promise.all([
    prisma.ticket.findMany({
      where,
      include: { engineer: { select: { id: true, name: true } } },
      orderBy: { startDate: 'desc' },
      skip,
      take: perPage,
    }),
    prisma.ticket.count({ where }),
  ])

  return NextResponse.json({ tickets, total, page, perPage, totalPages: Math.ceil(total / perPage) })
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()

  const {
    ticketNumber,
    startDate,
    estimatedEnd,
    actualEnd,
    category,
    issueType,
    urgency,
    status,
    popZone,
    designPartner,
    subcontractor,
    description,
    canUserSolve,
    documentationStatus,
    solutionId,
    engineerId,
    isValidTicket,
    isOutlier,
    issueTopic,
    solutionTopic,
    documentationIds,
    onHoldReason,
    escalationReason,
  } = body

  if (!ticketNumber || !startDate || !category || !issueType || !engineerId) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }
  if (urgency !== 'LOW' && urgency !== 'MEDIUM' && urgency !== 'HIGH') {
    return NextResponse.json({ error: 'Choose an urgency.' }, { status: 400 })
  }
  if (typeof popZone !== 'string' || !popZone.trim()) {
    return NextResponse.json({ error: 'Pick at least one POP zone.' }, { status: 400 })
  }
  if (typeof designPartner !== 'string' || !designPartner.trim()) {
    return NextResponse.json({ error: 'Choose a design partner.' }, { status: 400 })
  }
  if (typeof issueTopic !== 'string' || !issueTopic.trim()) {
    return NextResponse.json({ error: 'Pick at least one issue topic.' }, { status: 400 })
  }
  if (typeof description !== 'string' || !description.trim()) {
    return NextResponse.json({ error: 'Describe the issue.' }, { status: 400 })
  }

  if (isDirectEscalation(null, status)) {
    return NextResponse.json({ error: GATE_MESSAGE }, { status: 400 })
  }

  if ((status === 'DONE' || status === 'DONE_BY_L2') && !issueTopic) {
    return NextResponse.json({ error: 'Issue Topic is required when status is Done.' }, { status: 400 })
  }
  if ((status === 'DONE' || status === 'DONE_BY_L2') && !actualEnd) {
    return NextResponse.json({ error: 'Actual End date is required when status is Done.' }, { status: 400 })
  }
  if ((status === 'DONE' || status === 'DONE_BY_L2') && (!documentationStatus || documentationStatus === 'UNKNOWN')) {
    return NextResponse.json({ error: 'Documentation Status is required when status is Done.' }, { status: 400 })
  }
  if (status === 'ON_HOLD' && !description?.trim()) {
    return NextResponse.json({ error: 'Description is required to justify why the ticket is On Hold.' }, { status: 400 })
  }

  if (status === 'ON_HOLD' && !isOnHoldReason(onHoldReason)) {
    return NextResponse.json({ error: 'Choose why the ticket is on hold.' }, { status: 400 })
  }

  if (status === 'REOPENED') {
    return NextResponse.json({ error: 'A new ticket cannot be created as Reopened.' }, { status: 400 })
  }
  if (escalationReason != null && escalationReason !== '' && !isEscalationReason(escalationReason)) {
    return NextResponse.json({ error: 'Unknown escalation reason.' }, { status: 400 })
  }
  if (status === 'ESCALATED_TO_L2' && !isEscalationReason(escalationReason)) {
    return NextResponse.json({ error: 'Choose why the ticket is escalated to L2.' }, { status: 400 })
  }

  if (status === 'ESCALATED_TO_L2' && !description?.includes('atlassian.net')) {
    return NextResponse.json({ error: 'A Jira ticket link (atlassian.net) is required in the description when escalating to L2.' }, { status: 400 })
  }

  // Nobody can be given a ticket on days they're away (leave or project work); they may still log one for themselves.
  const away = await assignmentBlock([engineerId], (session.user as { id?: string }).id)
  if (away) return NextResponse.json({ error: away }, { status: 400 })

  const docIdList: string[] = documentationIds
    ? String(documentationIds).split(',').map((s: string) => s.trim()).filter(Boolean)
    : []

  try {
    // Received and assigned are set by the server only, never from the body.
    const now = new Date()
    const ticket = await prisma.ticket.create({
      data: {
        createdAt: now,
        receivedAt: now,
        assignedAt: now,
        ticketNumber,
        startDate: new Date(startDate),
        estimatedEnd: estimatedEnd ? new Date(estimatedEnd) : undefined,
        actualEnd: actualEnd ? new Date(actualEnd) : undefined,
        category,
        issueType,
        urgency,
        status: status ?? 'NOT_YET_STARTED',
        popZone,
        designPartner,
        subcontractor: subcontractor ?? '',
        description: description ?? undefined,
        canUserSolve: canUserSolve ?? 'NO',
        documentationStatus: documentationStatus ?? 'UNKNOWN',
        solutionId: solutionId || undefined,
        documentations: docIdList.length ? { connect: docIdList.map(id => ({ id })) } : undefined,
        engineerId,
        isValidTicket: isValidTicket ?? true,
        isOutlier: isOutlier ?? false,
        issueTopic: issueTopic ?? undefined,
        solutionTopic: solutionTopic ?? undefined,
        ...(isEscalationReason(escalationReason) ? { escalationReason } : {}),
        ...(status === 'DONE' || status === 'DONE_BY_L2' ? { solvedAt: now, solvedById: (session.user as { id?: string }).id ?? null } : {}),
        ...(status === 'ON_HOLD' ? { onHoldReason, onHoldAt: now } : {}),
      },
      include: { engineer: { select: { id: true, name: true } } },
    })
    // Logged for someone else: tell them. A failure here must not fail the created ticket.
    await notifyAssignments({ ticketId: ticket.id, actorId: (session.user as { id?: string }).id, owner: engineerId })
      .catch(err => console.error('Assignment notification failed', err))
    return NextResponse.json(ticket, { status: 201 })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    if (msg.includes('Unique constraint') && msg.includes('ticketNumber')) {
      return NextResponse.json({ error: 'Ticket number already exists' }, { status: 409 })
    }
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
