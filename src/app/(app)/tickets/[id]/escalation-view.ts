/** What an engineer sees of an L2 request on the ticket page: a pill per state, and Rework hints. Never a score or route. */
import type { Tone } from '@mdesign-solutions/ui'
import type { EvidencePart } from '@/lib/escalation/evidence'

export interface RequestPillInput {
  state: string
  autoWithdrawn: boolean
  assigneeName: string | null
  deciderName: string | null
}

export function requestPill(r: RequestPillInput): { tone: Tone; label: string } {
  switch (r.state) {
    case 'PENDING': return { tone: 'info', label: 'L2 request pending' }
    case 'APPROVED': return { tone: 'success', label: 'Approved for L2' }
    case 'ASSIGNED': return { tone: 'info', label: `Assigned to ${r.assigneeName ?? 'an engineer'}` }
    case 'SOLVED_BY_REVIEWER': return { tone: 'neutral', label: `Taken over by ${r.deciderName ?? 'a reviewer'}` }
    case 'SENT_BACK': return { tone: 'warning', label: 'Sent back' }
    default: return { tone: 'neutral', label: r.autoWithdrawn ? 'Withdrawn: solved at L1' : 'Withdrawn' }
  }
}

/** One line per evidence part that did not count, for the Rework answer (Phase 2). */
const MISSING: Array<[EvidencePart, string]> = [
  ['complete', 'Fill in all the evidence for the reason.'],
  ['l1Time', 'Work on it at L1 a little longer.'],
  ['uncommonAtL1', 'The team usually solves this topic at L1.'],
  ['noSolution', 'A solution for this topic is in the Library. Check it first.'],
  ['helpAsked', 'Ask the team for help first.'],
]

export function missingPartLines(parts: readonly string[]): string[] {
  return MISSING.filter(([p]) => !parts.includes(p)).map(([, line]) => line)
}
