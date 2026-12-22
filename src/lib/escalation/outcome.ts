// What a ticket change means for its latest escalation request. Pure; the writes live in actions.server.ts.
export type OutcomeInput = {
  from: string
  to: string
  archiving: boolean
  request: { state: string; sampled: boolean; selfApproved: boolean; hasReviewerEntry: boolean; hasOutcomeEntry: boolean } | null
  /** The ticket left L2 after the request was approved. */
  wasAtL2Since: boolean
}

export type OutcomeAction = 'withdraw' | 'outcomeValid' | 'flagAdmin'

export function outcomeAction(i: OutcomeInput): OutcomeAction | null {
  const r = i.request
  if (!r) return null
  const solved = i.to === 'DONE' || i.to === 'DONE_BY_L2'
  if (r.state === 'PENDING') return solved || i.archiving ? 'withdraw' : null
  // A self-approved request never counts, so it needs no outcome and no admin verdict.
  if (r.state !== 'APPROVED' || r.selfApproved) return null
  // An archive-only change (status unchanged) must not re-score the request.
  if (i.from === i.to) return null
  if (i.to === 'DONE_BY_L2') return !r.sampled && !r.hasReviewerEntry && !r.hasOutcomeEntry ? 'outcomeValid' : null
  if (i.to === 'DONE') return i.wasAtL2Since && !r.hasReviewerEntry ? 'flagAdmin' : null
  return null
}
