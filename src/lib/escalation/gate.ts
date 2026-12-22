/** Pure (no Prisma): imported by client components too. */

export const GATE_MESSAGE = 'Use "Request L2" on the ticket page: escalations are reviewed before they reach L2.'

/** A status change that would put a ticket at L2 without an approved request. */
export function isDirectEscalation(from: string | null, to: string | undefined): boolean {
  return to === 'ESCALATED_TO_L2' && from !== 'ESCALATED_TO_L2'
}
