/** Pure rules for deciding, giving an admin verdict on, contesting and settling an escalation request (no Prisma). */
import type { EscalationVerdict } from '@prisma/client'
import { jiraUrl } from '@/lib/jira-link'
import { ALLOWED_VERDICTS, canContest, type Action } from './routing'

export const DECISION_NOTE_MIN = 5
export const CONTEST_NOTE_MIN = 10

const ACTIONS = Object.keys(ALLOWED_VERDICTS) as Action[]
const VERDICTS: readonly EscalationVerdict[] = ['VALID', 'VALID_WRONG_ROUTE', 'PARTLY_VALID', 'NOT_VALID']

const isAction = (v: unknown): v is Action => typeof v === 'string' && (ACTIONS as string[]).includes(v)
const isVerdict = (v: unknown): v is EscalationVerdict => typeof v === 'string' && (VERDICTS as string[]).includes(v)
const asObject = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

type Fail = { ok: false; error: string }

export type ParsedDecision =
  | Fail
  | {
      ok: true; action: Action; verdict: EscalationVerdict; note: string; assigneeId: string | null; solutionId: string | null
      /** APPROVE only: the Jira link the reviewer sent, as typed (checked by approvalJira). */
      jiraLink: string | null
    }

export function parseDecisionBody(body: unknown): ParsedDecision {
  const b = asObject(body)
  if (!isAction(b.action)) return { ok: false, error: 'Choose a decision.' }
  if (!isVerdict(b.verdict)) return { ok: false, error: 'Choose a verdict.' }
  if (!ALLOWED_VERDICTS[b.action].includes(b.verdict)) return { ok: false, error: 'This verdict does not fit that decision.' }
  const note = text(b.note)
  if (note.length < DECISION_NOTE_MIN) {
    return { ok: false, error: `Write a note of at least ${DECISION_NOTE_MIN} characters.` }
  }
  const assigneeId = b.action === 'ASSIGN' ? text(b.assigneeId) || null : null
  if (b.action === 'ASSIGN' && !assigneeId) return { ok: false, error: 'Choose an engineer to assign.' }
  // A Library solution: the one the reviewer used (Solve), or one to try first (Send back).
  const solutionId = b.action === 'SOLVE' || b.action === 'SEND_BACK' ? text(b.solutionId) || null : null
  const jiraLink = b.action === 'APPROVE' ? text(b.jiraLink) || null : null
  return { ok: true, action: b.action, verdict: b.verdict, note, assigneeId, solutionId, jiraLink }
}

export const APPROVE_JIRA_ERROR = 'Add the Jira ticket link (atlassian.net) to approve L2.'

/**
 * The Jira link an approval to L2 uses: the one sent with it, else the one already in the ticket description.
 * `addToDescription` when the sent link is not exactly the description's first Jira link (the one jiraUrl and the L2
 * views read). Null when neither has a Jira link.
 */
export function approvalJira(
  sent: string | null | undefined,
  description: string | null | undefined,
): { link: string; addToDescription: boolean } | null {
  const fromSent = jiraUrl(sent)
  if (fromSent) return { link: fromSent, addToDescription: jiraUrl(description) !== fromSent }
  const inDescription = jiraUrl(description)
  return inDescription ? { link: inDescription, addToDescription: false } : null
}

/**
 * The description whose first Jira link (jiraUrl) is `link`: unchanged when it already is; else the first Jira link is
 * replaced in place; else the link goes on its own line at the end (just the link when the description is empty).
 */
export function descriptionWithJira(description: string | null | undefined, link: string): string {
  const current = description ?? ''
  const first = jiraUrl(current)
  if (first === link) return current
  if (first) return current.replace(first, link)
  const before = current.trimEnd()
  return before ? `${before}\n\nJira: ${link}` : link
}

/**
 * ASSIGN adds an active engineer who is not the owner and not already a co-engineer (as "Assign an engineer" does),
 * and not the reviewer deciding: they use "Take it over" for that.
 */
export function assigneeError(
  assignee: { id: string; active: boolean; role: string } | null,
  ticket: { engineerId: string; coEngineerIds: string[] },
  actorId?: string,
): string | null {
  if (!assignee || !assignee.active || assignee.role !== 'ENGINEER') return 'Choose an active engineer to assign.'
  if (actorId && assignee.id === actorId) return "Use 'Take it over' to work on it yourself."
  if (assignee.id === ticket.engineerId) return 'This engineer owns the ticket.'
  if (ticket.coEngineerIds.includes(assignee.id)) return 'This engineer already works on the ticket.'
  return null
}

export type ParsedVerdict = Fail | { ok: true; verdict: EscalationVerdict; note: string }

/** Admin verdict or contest settlement: any verdict, with a note. */
export function parseVerdictBody(body: unknown): ParsedVerdict {
  const b = asObject(body)
  if (!isVerdict(b.verdict)) return { ok: false, error: 'Choose a verdict.' }
  const note = text(b.note)
  if (note.length < DECISION_NOTE_MIN) {
    return { ok: false, error: `Write a note of at least ${DECISION_NOTE_MIN} characters.` }
  }
  return { ok: true, verdict: b.verdict, note }
}

/** An admin verdict is for an approved request picked for a check (sampled or flagged) that has no reviewer verdict. */
export function verdictError(r: {
  state: string
  sampled: boolean
  needsAdminVerdict: boolean
  hasReviewerVerdict: boolean
}): string | null {
  if (r.state !== 'APPROVED' || !(r.sampled || r.needsAdminVerdict)) return 'This request does not need a verdict.'
  if (r.hasReviewerVerdict) return 'This request already has a verdict.'
  return null
}

export function parseContestBody(body: unknown): Fail | { ok: true; note: string } {
  const note = text(asObject(body).note)
  if (note.length < CONTEST_NOTE_MIN) {
    return { ok: false, error: `Explain why in at least ${CONTEST_NOTE_MIN} characters.` }
  }
  return { ok: true, note }
}

const DECIDED_STATES = ['APPROVED', 'ASSIGNED', 'SOLVED_BY_REVIEWER', 'SENT_BACK']

/**
 * The requester contests a reviewed decision once, within the contest window. `reviewedAt` is when the latest REVIEWER
 * verdict was given (a reviewer's decision or an admin verdict): the window starts there, else at the decision.
 */
export function contestError(
  r: { state: string; decidedAt: Date | null; contestedAt: Date | null; reviewedAt: Date | null },
  now: Date,
  contestDays: number,
): string | null {
  const start = r.reviewedAt ?? r.decidedAt
  if (!DECIDED_STATES.includes(r.state) || !r.reviewedAt || !start) return 'There is no decision to contest.'
  if (r.contestedAt) return 'This decision was already contested.'
  if (!canContest(start, now, contestDays, false)) return 'The time to contest this decision has passed.'
  return null
}

/**
 * The request a viewer may contest on a ticket: their most recent request with a reviewer verdict, when it can still
 * be contested, even if a newer request was made since. `requests` is newest first.
 */
export function contestableRequest<
  T extends { requestedById: string; state: string; decidedAt: Date | null; contestedAt: Date | null; reviewedAt: Date | null },
>(requests: readonly T[], viewerId: string | null | undefined, now: Date, contestDays: number): T | null {
  if (!viewerId) return null
  const latest = requests.find(r => r.requestedById === viewerId && r.reviewedAt)
  return latest && contestError(latest, now, contestDays) === null ? latest : null
}

type TicketPeople = { engineerId: string; coEngineerIds: string[] }

const worksOn = (userId: string, t: TicketPeople) => userId === t.engineerId || t.coEngineerIds.includes(userId)

/** An admin verdict comes from an admin who did not make the request and is not the owner or a co-engineer. */
export function adminVerdictError(
  user: { id?: string | null; role?: string | null },
  requestedById: string,
  ticket: TicketPeople,
): string | null {
  if (user.role !== 'ADMIN' || !user.id) return 'Only an admin can give this verdict.'
  if (user.id === requestedById) return 'You cannot give the verdict on your own request.'
  if (worksOn(user.id, ticket)) return 'You work on this ticket, so another admin must give the verdict.'
  return null
}

/**
 * Another admin (not the decider, the author of the reviewer verdict, the requester, the owner or a co-engineer)
 * settles an open contest. `reviewedById` is who gave the latest REVIEWER verdict.
 */
export function settleError(
  r: {
    requestedById: string; decidedById: string | null; reviewedById: string | null
    contestedAt: Date | null; contestResolvedAt: Date | null
  },
  user: { id?: string | null; role?: string | null },
  ticket: TicketPeople,
): { status: 403 | 409; error: string } | null {
  if (user.role !== 'ADMIN' || !user.id) return { status: 403, error: 'Only an admin can settle a contest.' }
  if (user.id === r.decidedById || user.id === r.reviewedById) {
    return { status: 403, error: 'Another admin must settle a contest on your decision.' }
  }
  if (user.id === r.requestedById) return { status: 403, error: 'You cannot settle a contest on your own request.' }
  if (worksOn(user.id, ticket)) return { status: 403, error: 'You work on this ticket, so another admin must settle it.' }
  if (!r.contestedAt || r.contestResolvedAt) return { status: 409, error: 'There is no open contest.' }
  return null
}

/**
 * Who hears about a contest: admins who could settle it (not the deciders, meaning the decider and the author of the
 * reviewer verdict, nor the requester, the owner or a co-engineer).
 */
export function contestRecipients(
  adminIds: string[],
  deciders: Array<string | null>,
  requesterId: string,
  ticket: TicketPeople,
): string[] {
  return [...new Set(adminIds)].filter(id => !deciders.includes(id) && id !== requesterId && !worksOn(id, ticket))
}
