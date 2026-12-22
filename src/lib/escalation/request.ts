/** Pure rules for making and withdrawing an L2 escalation request (no Prisma). The DB code lives in *.server.ts. */
import type { EscalationRoute } from '@prisma/client'
import type { DashboardSettings } from '@/lib/dashboard-settings'
import { isEscalationReason, type EscalationReason } from '@/lib/escalation-reasons'
import { splitTopics } from '@/lib/ticket-topics'
import type { Evidence } from './evidence'
import type { ScoredRequest } from './credibility'

/** Minimum length of the "why it still needs L2" note that overrides a Rework route (Phase 2). */
export const OVERRIDE_MIN_LENGTH = 20

const EVIDENCE_TEXT_KEYS = [
  'tried', 'missingPermission', 'tool', 'toolNeed', 'steps', 'expectedActual', 'recordId', 'justification',
] as const satisfies ReadonlyArray<keyof Evidence>

/** The known evidence fields of a request body, trimmed. Anything else is dropped. */
export function pickEvidence(raw: unknown): Evidence {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: Evidence = { tried: '' }
  for (const k of EVIDENCE_TEXT_KEYS) {
    if (typeof src[k] === 'string') out[k] = (src[k] as string).trim()
  }
  if ('solutionLookedAt' in src) {
    const v = src.solutionLookedAt
    out.solutionLookedAt = typeof v === 'string' && v.trim() ? v.trim() : null
  }
  return out
}

const optionalText = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

export type ParsedRequestBody =
  | { ok: false; error: string }
  | {
      ok: true; reason: EscalationReason; evidence: Evidence; whatChanged: string | null; override: string | null
      /** Optional: an admin's Jira link, used when their request approves itself (see selfApproves). */
      jiraLink: string | null
    }

export function parseRequestBody(body: unknown): ParsedRequestBody {
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  if (!isEscalationReason(b.reason)) return { ok: false, error: 'Choose why the ticket needs L2.' }
  return {
    ok: true,
    reason: b.reason,
    evidence: pickEvidence(b.evidence),
    whatChanged: optionalText(b.whatChanged),
    override: optionalText(b.override),
    jiraLink: optionalText(b.jiraLink),
  }
}

export const SELF_APPROVE_JIRA_ERROR = 'Add the Jira ticket link: nobody else can review this request, so it is approved straight away.'

/** Per topic: share of tickets closed at L1 (DONE) among closed tickets (DONE + DONE_BY_L2); null when none. */
export function topicL1Rates(
  topics: string[],
  rows: Array<{ issueTopic: string | null; status: string }>,
): Array<{ topic: string; rate: number | null }> {
  const counts = new Map(topics.map(t => [t, { l1: 0, all: 0 }]))
  for (const row of rows) {
    if (row.status !== 'DONE' && row.status !== 'DONE_BY_L2') continue
    for (const t of splitTopics(row.issueTopic)) {
      const c = counts.get(t)
      if (!c) continue
      c.all++
      if (row.status === 'DONE') c.l1++
    }
  }
  return topics.map(topic => {
    const c = counts.get(topic)!
    return { topic, rate: c.all === 0 ? null : c.l1 / c.all }
  })
}

/** Whether a ticket's issueTopic shares a whole topic with `topics`. */
export function sharesTopic(topics: string[], issueTopic: string | null | undefined): boolean {
  return splitTopics(issueTopic).some(t => topics.includes(t))
}

/** When L1 work on the ticket started: assigned, else received, else created. */
export function l1SinceOf(t: { assignedAt: Date | null; receivedAt: Date | null; createdAt: Date }): Date {
  return t.assignedAt ?? t.receivedAt ?? t.createdAt
}

export interface RequestRowForScore {
  id: string
  requestedById: string
  createdAt: Date
  selfApproved: boolean
  state: string
  contestedAt: Date | null
  verdicts: Array<{ verdict: string; source: string; weight: number; createdAt: Date }>
}

export function toScoredRequest(row: RequestRowForScore): ScoredRequest {
  return {
    requestId: row.id,
    engineerId: row.requestedById,
    requestedAt: row.createdAt,
    selfApproved: row.selfApproved,
    state: row.state,
    contestedAt: row.contestedAt,
    entries: [...row.verdicts]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(v => ({ verdict: v.verdict, source: v.source, weight: v.weight, createdAt: v.createdAt })),
  }
}

const ESC_KEYS = [
  'escMinL1Hours', 'escTopicL1Percent', 'escOverdueHours', 'escLateDays', 'escSampleRatePercent',
  'escContestDays', 'escEnforceRouting', 'escDayStartHour', 'escDayEndHour',
] as const

export type EscalationSettingsSnap = Pick<DashboardSettings, (typeof ESC_KEYS)[number]>

/** The escalation settings in force, stored on each request. */
export function escalationSettingsSnap(s: DashboardSettings): EscalationSettingsSnap {
  return Object.fromEntries(ESC_KEYS.map(k => [k, s[k]])) as EscalationSettingsSnap
}

/** A re-request after Send back must say what changed. */
export function needsWhatChanged(latestState: string | null, whatChanged: string | null): boolean {
  return latestState === 'SENT_BACK' && !whatChanged
}

export type RouteChoice =
  | { kind: 'route'; route: EscalationRoute; overrideNote: string | null }
  | { kind: 'rework' }
  | { kind: 'shortOverride' }

/**
 * Phase 1 (not enforced): always REVIEW. Phase 2: the suggestion; REWORK needs an override note, which makes it REVIEW.
 * FAST_LANE approves with no reviewer, so it needs a Jira link already in the description (`hasJira`); else REVIEW.
 */
export function chooseRoute(enforce: boolean, suggested: EscalationRoute, override: string | null, hasJira: boolean): RouteChoice {
  if (!enforce) return { kind: 'route', route: 'REVIEW', overrideNote: null }
  if (suggested === 'FAST_LANE' && !hasJira) return { kind: 'route', route: 'REVIEW', overrideNote: null }
  if (suggested !== 'REWORK') return { kind: 'route', route: suggested, overrideNote: null }
  if (!override) return { kind: 'rework' }
  if (override.length < OVERRIDE_MIN_LENGTH) return { kind: 'shortOverride' }
  return { kind: 'route', route: 'REVIEW', overrideNote: override }
}

/** The requester, the ticket's owner or an admin can withdraw a pending request. */
export function canWithdrawRequest(
  user: { id?: string | null; role?: string | null },
  request: { requestedById: string },
  ticket: { engineerId: string },
): boolean {
  if (user.role === 'ADMIN') return true
  return !!user.id && (user.id === request.requestedById || user.id === ticket.engineerId)
}

/**
 * Only an admin's own request approves itself, and only when nobody else may review it. Anyone else's request waits
 * (overdue reminders alert the admins).
 */
export function selfApproves(route: EscalationRoute, reviewerCount: number, requesterRole: string | null | undefined): boolean {
  return route === 'REVIEW' && reviewerCount === 0 && requesterRole === 'ADMIN'
}

/**
 * Who sees a ticket's L2 request card (the reviewer's note, the evidence): the requester, the owner, the co-engineers,
 * admins and reviewers. Other engineers only see the pending pill.
 */
export function canSeeRequestPanel(
  viewer: { id?: string | null; role?: string | null },
  isReviewer: boolean,
  requestedById: string,
  ticket: { engineerId: string; coEngineerIds: string[] },
): boolean {
  if (viewer.role === 'ADMIN' || isReviewer) return true
  if (!viewer.id) return false
  return viewer.id === requestedById || viewer.id === ticket.engineerId || ticket.coEngineerIds.includes(viewer.id)
}
