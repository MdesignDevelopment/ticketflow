/**
 * Internal dashboard › Escalation quality (ADMIN only): what happened to the L2 requests of a period, how
 * credible each engineer's requests are and how the reviewers decide. Pure: the API route loads the rows.
 */
import { credibilityOf, effectiveVerdict, teamRate, type Band, type ScoredRequest } from '@/lib/escalation/credibility'
import { isOverdue } from '@/lib/escalation/routing'
import { ESCALATION_REASONS } from '@/lib/escalation-reasons'

/** A verdict entry with its author (null for OUTCOME entries). */
export type QualityEntry = ScoredRequest['entries'][number] & { byId: string | null }

/** One request, all time. `requestedAt` is the request's createdAt; the period applies to it. */
export interface QualityRequest extends ScoredRequest {
  entries: QualityEntry[]
  ticketId: string
  reason: string
  route: string
  suggestedRoute: string
  late: boolean
  autoWithdrawn: boolean
}

export interface QualityInput {
  /** Every request ever (credibility is all-time); the counts keep those made in [from, to]. */
  requests: QualityRequest[]
  /** The engineers listed in the table: active engineers with at least one request ever. */
  users: Array<{ id: string; name: string }>
  /** Names of anyone who may appear (reviewers included), by user id. */
  names: Record<string, string>
  now: Date
  from: Date
  to: Date
  overdueHours: number
  startHour: number
  endHour: number
}

export interface QualityData {
  totals: {
    requests: number; approved: number; sentBack: number; assigned: number; solvedByReviewer: number
    withdrawn: number; solvedWhilePending: number; pending: number; overdue: number; validRate: number | null
  }
  byReason: Array<{ reason: string; requests: number; valid: number; partly: number; notValid: number }>
  /** Sorted by name. */
  engineers: Array<{
    id: string; name: string; credibility: number; confidence: number; band: Band
    requests: number; valid: number; partly: number; notValid: number; late: number; reRequests: number
  }>
  /** Sorted by name. */
  reviewers: Array<{ id: string; name: string; decisions: number; valid: number; partly: number; notValid: number; wrongRoute: number; overturned: number }>
  /** Phase 1 calibration: REVIEW is matched by any decision, FAST_LANE by Approve, REWORK by Send back. */
  routeMatch: { compared: number; matched: number }
}

/** What the API answers: the figures, and whether credibility is still calibrating (Phase 1, routing not enforced). */
export type QualityResponse = QualityData & { calibrating: boolean }

const DECIDED = new Set(['APPROVED', 'ASSIGNED', 'SOLVED_BY_REVIEWER', 'SENT_BACK'])

type Buckets = { valid: number; partly: number; notValid: number }

/** Adds a request's effective verdict (1, 0.5, 0) to its bucket; no verdict adds nothing. */
function addVerdict(b: Buckets, r: ScoredRequest): void {
  const v = effectiveVerdict(r)
  if (!v) return
  if (v.value === 1) b.valid++
  else if (v.value === 0) b.notValid++
  else b.partly++
}

function routeMatched(suggested: string, state: string): boolean {
  if (suggested === 'REVIEW') return true
  if (suggested === 'FAST_LANE') return state === 'APPROVED'
  if (suggested === 'REWORK') return state === 'SENT_BACK'
  return false
}

const byCreatedAt = (a: QualityEntry, b: QualityEntry) => a.createdAt.getTime() - b.createdAt.getTime()

/** Authors of REVIEWER entries a CONTEST entry changed: each CONTEST against the REVIEWER entry just before it. */
function overturnedBy(entries: QualityEntry[]): string[] {
  const out: string[] = []
  let lastReviewer: QualityEntry | null = null
  for (const e of [...entries].sort(byCreatedAt)) {
    if (e.source === 'REVIEWER') lastReviewer = e
    else if (e.source === 'CONTEST' && lastReviewer?.byId && e.verdict !== lastReviewer.verdict) out.push(lastReviewer.byId)
  }
  return out
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en-GB')

export function buildQuality(input: QualityInput): QualityData {
  const { requests, now, from, to } = input
  const inPeriod = requests.filter(r => r.requestedAt.getTime() >= from.getTime() && r.requestedAt.getTime() <= to.getTime())
  const periodSet = new Set(inPeriod)

  // ── Totals ─────────────────────────────────────────────────────────────────
  const count = (pred: (r: QualityRequest) => boolean) => inPeriod.filter(pred).length
  const verdicts = inPeriod.map(effectiveVerdict).filter(v => v != null)
  const totals: QualityData['totals'] = {
    requests: inPeriod.length,
    approved: count(r => r.state === 'APPROVED'),
    sentBack: count(r => r.state === 'SENT_BACK'),
    assigned: count(r => r.state === 'ASSIGNED'),
    solvedByReviewer: count(r => r.state === 'SOLVED_BY_REVIEWER'),
    // A system withdrawal (the ticket was solved or left the escalation path while pending) counts in
    // solvedWhilePending only; withdrawn counts the manual ones, so no request is counted twice.
    withdrawn: count(r => r.state === 'WITHDRAWN' && !r.autoWithdrawn),
    solvedWhilePending: count(r => r.state === 'WITHDRAWN' && r.autoWithdrawn),
    pending: count(r => r.state === 'PENDING'),
    overdue: count(r => r.state === 'PENDING' && isOverdue(r.requestedAt, now, input.overdueHours, input.startHour, input.endHour)),
    validRate: verdicts.length === 0 ? null : verdicts.reduce((n, v) => n + v.value, 0) / verdicts.length,
  }

  // ── By reason, in the reasons order (unknown reasons last) ────────────────
  const reasonRows = new Map<string, QualityData['byReason'][number]>()
  for (const r of inPeriod) {
    const row = reasonRows.get(r.reason) ?? { reason: r.reason, requests: 0, valid: 0, partly: 0, notValid: 0 }
    row.requests++
    addVerdict(row, r)
    reasonRows.set(r.reason, row)
  }
  const reasonIndex = (reason: string) => {
    const i = (ESCALATION_REASONS as readonly string[]).indexOf(reason)
    return i < 0 ? ESCALATION_REASONS.length : i
  }
  const byReason = [...reasonRows.values()].sort((a, b) => reasonIndex(a.reason) - reasonIndex(b.reason))

  // ── Engineers: period counts, all-time credibility (team rate over everyone) ──
  const team = teamRate(requests, now)
  const engineers = input.users.map(u => {
    const mine = requests.filter(r => r.engineerId === u.id)
    const cred = credibilityOf(mine, team, now)
    const row = {
      id: u.id, name: u.name, credibility: cred.score, confidence: cred.confidence, band: cred.band,
      requests: 0, valid: 0, partly: 0, notValid: 0, late: 0, reRequests: 0,
    }
    for (const r of mine) {
      if (!periodSet.has(r)) continue
      row.requests++
      addVerdict(row, r)
      if (r.late) row.late++
      // A re-request: the same engineer had an earlier request on this ticket that was sent back.
      if (mine.some(p => p !== r && p.ticketId === r.ticketId && p.state === 'SENT_BACK' && p.requestedAt < r.requestedAt)) row.reRequests++
    }
    return row
  }).sort(byName)

  // ── Reviewers: the latest REVIEWER entry of each request in the period ────
  const reviewerRows = new Map<string, QualityData['reviewers'][number]>()
  const reviewerRow = (id: string) => {
    let row = reviewerRows.get(id)
    if (!row) {
      row = { id, name: input.names[id] ?? 'Unknown user', decisions: 0, valid: 0, partly: 0, notValid: 0, wrongRoute: 0, overturned: 0 }
      reviewerRows.set(id, row)
    }
    return row
  }
  for (const r of inPeriod) {
    const latest = r.entries.filter(e => e.source === 'REVIEWER').sort(byCreatedAt).at(-1)
    if (latest?.byId) {
      const row = reviewerRow(latest.byId)
      row.decisions++
      if (latest.verdict === 'VALID') row.valid++
      else if (latest.verdict === 'PARTLY_VALID') row.partly++
      else if (latest.verdict === 'NOT_VALID') row.notValid++
      else if (latest.verdict === 'VALID_WRONG_ROUTE') row.wrongRoute++
    }
    for (const id of overturnedBy(r.entries)) reviewerRow(id).overturned++
  }
  const reviewers = [...reviewerRows.values()].sort(byName)

  // ── Route match (Phase 1 calibration): reviewer decisions only ────────────
  const decided = inPeriod.filter(r => DECIDED.has(r.state) && !r.selfApproved)
  const routeMatch = { compared: decided.length, matched: decided.filter(r => routeMatched(r.suggestedRoute, r.state)).length }

  return { totals, byReason, engineers, reviewers, routeMatch }
}
