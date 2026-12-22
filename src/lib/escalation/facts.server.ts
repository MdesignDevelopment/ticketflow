// Loads what the escalation engine scores from the database. The rules themselves are pure (evidence.ts,
// credibility.ts, request.ts); this file only reads rows and hands them over.
import { prisma } from '@/lib/prisma'
import type { DashboardSettings } from '@/lib/dashboard-settings'
import type { EscalationReason } from '@/lib/escalation-reasons'
import { businessHoursBetween } from '@/lib/business-hours'
import { splitTopics } from '@/lib/ticket-topics'
import { evidenceErrors, type Evidence, type EvidenceFacts } from './evidence'
import { credibilityOf, teamRate, type Credibility } from './credibility'
import { l1SinceOf, sharesTopic, toScoredRequest, topicL1Rates } from './request'

const DAY_MS = 86_400_000
const TOPIC_WINDOW_DAYS = 90

export interface LoadedEvidenceFacts extends EvidenceFacts {
  l1Since: Date
  /** A Solution linked to a ticket that shares a topic, shown with a Rework answer. */
  solutionHint: { id: string; title: string } | null
}

export async function loadEvidenceFacts(
  ticketId: string,
  reason: EscalationReason,
  evidence: Evidence,
  settings: DashboardSettings,
  now: Date = new Date(),
): Promise<LoadedEvidenceFacts> {
  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id: ticketId },
    select: {
      issueTopic: true, urgency: true, assignedAt: true, receivedAt: true, createdAt: true, helpRequestedAt: true,
      _count: { select: { coEngineers: true } },
    },
  })
  const topics = splitTopics(ticket.issueTopic)
  const topicFilter = topics.map(t => ({ issueTopic: { contains: t } }))

  const [closed, withSolution, helpHistory] = await Promise.all([
    topics.length === 0 ? [] : prisma.ticket.findMany({
      where: {
        solvedAt: { gte: new Date(now.getTime() - TOPIC_WINDOW_DAYS * DAY_MS) },
        status: { in: ['DONE', 'DONE_BY_L2'] },
        OR: topicFilter,
      },
      select: { issueTopic: true, status: true },
    }),
    topics.length === 0 ? [] : prisma.ticket.findMany({
      where: { id: { not: ticketId }, solutionId: { not: null }, OR: topicFilter },
      select: { issueTopic: true, solution: { select: { id: true, title: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.ticketHistory.count({ where: { ticketId, field: 'helpRequestedAt', newValue: { not: null } } }),
  ])

  const solutionTicket = withSolution.find(t => t.solution && sharesTopic(topics, t.issueTopic))
  const l1Since = l1SinceOf(ticket)
  return {
    reason,
    evidenceComplete: Object.keys(evidenceErrors(reason, evidence)).length === 0,
    l1Hours: businessHoursBetween(l1Since, now, settings.escDayStartHour, settings.escDayEndHour),
    minL1Hours: settings.escMinL1Hours,
    urgent: ticket.urgency === 'HIGH',
    topicL1Rates: topicL1Rates(topics, closed),
    topicL1Percent: settings.escTopicL1Percent,
    solutionExistsForTopic: !!solutionTicket,
    helpAsked: ticket.helpRequestedAt != null || ticket._count.coEngineers > 0 || helpHistory > 0,
    l1Since,
    solutionHint: solutionTicket?.solution ?? null,
  }
}

/** One engineer's credibility. The team rate is built from every engineer's requests (the requester included). */
export async function loadCredibility(engineerId: string, now: Date): Promise<Credibility> {
  const rows = await prisma.escalationRequest.findMany({
    where: { state: { not: 'WITHDRAWN' } },
    select: {
      id: true, requestedById: true, createdAt: true, selfApproved: true, state: true, contestedAt: true,
      verdicts: { select: { verdict: true, source: true, weight: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
    },
  })
  const all = rows.map(toScoredRequest)
  return credibilityOf(all.filter(r => r.engineerId === engineerId), teamRate(all, now), now)
}
