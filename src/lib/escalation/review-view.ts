/** What reviewers see of an L2 request: queue order, labels, bell text. Pure; never a credibility score. */
import type { EscalationRoute, EscalationVerdict } from '@prisma/client'
import type { EscalationReason } from '@/lib/escalation-reasons'
import type { Evidence, EvidencePart } from './evidence'
import { ALLOWED_VERDICTS, type Action } from './routing'

/** Who may review L2 requests: active admins, and active engineers an admin has allowed. Never external users. */
export function canReview(u: { role: string; active: boolean; canReviewEscalations: boolean }): boolean {
  return u.active && (u.role === 'ADMIN' || (u.role === 'ENGINEER' && u.canReviewEscalations))
}

const time = (d: Date | string) => new Date(d).getTime()

/** Urgent requests first, then the oldest first. Returns a new array. */
export function sortQueue<T extends { urgent: boolean; createdAt: Date | string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => Number(b.urgent) - Number(a.urgent) || time(a.createdAt) - time(b.createdAt))
}

/**
 * Whether a reviewer (already known to be an active admin or allowed reviewer) may decide this request: not their own
 * request, not a ticket they own or co-engineer on. Same rule as eligibleReviewerIds, without the query.
 */
export function canDecide(viewerId: string, requestedById: string, ticket: { engineerId: string; coEngineerIds: string[] }): boolean {
  return viewerId !== requestedById && viewerId !== ticket.engineerId && !ticket.coEngineerIds.includes(viewerId)
}

/**
 * Bell line for a stored escalation notification. ESCALATION_DECIDED goes to the requester for a decision, and to
 * admins for a contest (the actor is then the requester).
 */
export function escalationBellItem(n: {
  type: 'ESCALATION_REQUESTED' | 'ESCALATION_DECIDED'
  actorName: string | null
  recipientIsRequester: boolean
}): { kind: 'review' | 'decided'; text: string } {
  const who = n.actorName ?? 'Someone'
  if (n.type === 'ESCALATION_REQUESTED') return { kind: 'review', text: `${who} requests L2` }
  return { kind: 'decided', text: n.recipientIsRequester ? `${who} decided your L2 request` : `${who} contests an L2 decision` }
}

/** A ticket's request as the bell needs it to tell what an ESCALATION_DECIDED notification is about. */
export interface BellRequest {
  id: string
  createdAt: Date
  requestedById: string
  decidedById: string | null
  /** Author of the REVIEWER verdict (the decider, or the admin who gave the verdict). */
  reviewedById: string | null
  contestedAt: Date | null
  contestResolvedById: string | null
}

/**
 * Bell line for an ESCALATION_DECIDED notification, from the request it is about (a notification stores only the
 * ticket). A contest goes to admins, sent by the requester of the contested request; anything else goes to the
 * requester: a decision, an admin verdict, or a settled contest. Never the verdict itself. `requests` is newest first.
 */
export function decidedBellItem(
  n: { createdAt: Date; actorId: string | null; actorName: string | null },
  recipientId: string,
  requests: readonly BellRequest[],
): { text: string; requestId: string | null; contest: boolean } {
  const who = n.actorName ?? 'Someone'
  const before = requests.filter(r => r.createdAt.getTime() <= n.createdAt.getTime())
  const contested = before.filter(r => r.contestedAt && r.requestedById !== recipientId)
  const own = before.filter(r => r.requestedById === recipientId)
  const byActor = n.actorId ? contested.find(r => r.requestedById === n.actorId) : undefined
  if (byActor || own.length === 0) {
    const r = byActor ?? contested[0] ?? before[0]
    return { text: `${who} contests an L2 decision`, requestId: r?.id ?? null, contest: true }
  }
  const actor = n.actorId
  const r = (actor && own.find(x => x.decidedById === actor || x.reviewedById === actor || x.contestResolvedById === actor)) || own[0]
  const text = actor && r.contestResolvedById === actor ? `${who} reviewed your contest`
    : actor && !r.decidedById && r.reviewedById === actor ? `${who} reviewed your L2 request`
    : `${who} decided your L2 request`
  return { text, requestId: r.id, contest: false }
}

export interface L2BellEntry {
  requestId: string
  /** Unread "requests L2" notifications this entry stands for: "Mark as read" marks them all. */
  ids: string[]
  /** The overdue read key, when unread. */
  keys: string[]
  /** Past the overdue limit: shown with the overdue wording. */
  overdue: boolean
}

/**
 * One bell entry per pending L2 request: its unread "requests L2" notifications (several after a re-request on the
 * same ticket) and, for admins, its overdue reminder are merged, so marking the entry read clears everything behind
 * it. Notifications on tickets with no pending request are dropped. Entries with notifications come first.
 */
export function mergeL2BellEntries(
  stored: ReadonlyArray<{ id: string; ticketId: string }>,
  pendingOn: ReadonlyMap<string, string>,
  overdue: ReadonlyArray<{ requestId: string; key: string; read: boolean }>,
): L2BellEntry[] {
  const late = new Map(overdue.map(o => [o.requestId, o]))
  const entries = new Map<string, L2BellEntry>()
  for (const n of stored) {
    const requestId = pendingOn.get(n.ticketId)
    if (!requestId) continue
    const entry = entries.get(requestId) ?? { requestId, ids: [], keys: [], overdue: false }
    entry.ids.push(n.id)
    entries.set(requestId, entry)
  }
  for (const entry of entries.values()) {
    const o = late.get(entry.requestId)
    if (!o) continue
    entry.overdue = true
    if (!o.read) entry.keys.push(o.key)
  }
  for (const o of overdue) {
    if (!o.read && !entries.has(o.requestId)) entries.set(o.requestId, { requestId: o.requestId, ids: [], keys: [o.key], overdue: true })
  }
  return [...entries.values()]
}

/** 0.75 → "45 min", 2 → "2 h", 2.25 → "2 h 15 min". */
export function formatBusinessHours(hours: number): string {
  const total = Math.max(0, Math.round(hours * 60))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export const ROUTE_LABEL: Record<EscalationRoute, string> = { FAST_LANE: 'Fast lane', REVIEW: 'Review', REWORK: 'Rework' }

export const EVIDENCE_PART_LABEL: Record<EvidencePart, string> = {
  complete: 'Evidence complete',
  l1Time: 'Enough L1 time',
  uncommonAtL1: 'Topic rarely solved at L1',
  noSolution: 'No solution in the Library',
  helpAsked: 'Asked the team for help',
  otherCap: 'Capped: reason Other',
}

export const VERDICT_LABEL: Record<EscalationVerdict, string> = {
  VALID: 'Valid',
  VALID_WRONG_ROUTE: 'Valid but wrong route',
  PARTLY_VALID: 'Partly valid',
  NOT_VALID: 'Not valid',
}

const ALL_VERDICTS = Object.keys(VERDICT_LABEL) as EscalationVerdict[]

/** Verdict choices for an action (the API refuses the others); every verdict for an admin verdict (no action). */
export function verdictOptions(action: Action | null): Array<{ value: EscalationVerdict; label: string }> {
  return (action ? ALLOWED_VERDICTS[action] : ALL_VERDICTS).map(value => ({ value, label: VERDICT_LABEL[value] }))
}

/** The reviewer's four actions: radio label and description, primary button text, toast after it worked. */
export const ACTIONS: Array<{ value: Action; label: string; description: string; submit: string; done: string }> = [
  { value: 'APPROVE', label: 'Approve for L2', description: 'The ticket moves to Escalated to L2 with this reason.', submit: 'Approve for L2', done: 'Approved for L2' },
  { value: 'ASSIGN', label: 'Assign an engineer', description: 'Add an engineer as co-engineer. The owner stays.', submit: 'Assign engineer', done: 'Engineer assigned' },
  { value: 'SOLVE', label: 'Take it over', description: 'You join as co-engineer and solve it yourself.', submit: 'Take it over', done: 'You took it over' },
  { value: 'SEND_BACK', label: 'Send back', description: 'It stays at L1. Your note tells the engineer what to do next.', submit: 'Send back', done: 'Sent back' },
]

type TextKey = Exclude<keyof Evidence, 'solutionLookedAt'>

const FIELD_LABEL: Record<TextKey, string> = {
  missingPermission: 'Missing action or permission',
  tool: 'Tool',
  toolNeed: 'What it must do',
  steps: 'Steps to reproduce',
  expectedActual: 'Expected and actual result',
  recordId: 'Affected record or object ID',
  justification: 'Why it needs L2',
  tried: 'What was tried',
}

const REASON_FIELDS: Record<EscalationReason, TextKey[]> = {
  NEEDS_L2_RIGHTS: ['missingPermission'],
  NEEDS_L2_TOOLING: ['tool', 'toolNeed'],
  SYSTEM_BUG: ['steps', 'expectedActual'],
  MARLIN_DATA_ISSUE: ['recordId'],
  OTHER: ['justification'],
}

/** The filled evidence fields of a stored request, labelled, in the order of the request form. */
export function evidenceLines(evidence: unknown, reason: EscalationReason): Array<{ label: string; value: string }> {
  const e = evidence && typeof evidence === 'object' ? (evidence as Record<string, unknown>) : {}
  return [...REASON_FIELDS[reason], 'tried' as const].flatMap(key => {
    const v = e[key]
    return typeof v === 'string' && v.trim() ? [{ label: FIELD_LABEL[key], value: v.trim() }] : []
  })
}
