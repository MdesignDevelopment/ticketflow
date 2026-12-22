/**
 * Why a ticket is escalated to L2 (Prisma enum `EscalationReason`). The one mapping of
 * reason → words. Use it in forms, the ticket page and the dashboard.
 */
export const ESCALATION_REASONS = [
  'NEEDS_L2_RIGHTS',
  'NEEDS_L2_TOOLING',
  'SYSTEM_BUG',
  'MARLIN_DATA_ISSUE',
  'OTHER',
] as const

export type EscalationReason = (typeof ESCALATION_REASONS)[number]

export const ESCALATION_REASON_LABEL: Record<EscalationReason, string> = {
  NEEDS_L2_RIGHTS: 'Needs L2 rights',
  NEEDS_L2_TOOLING: 'Needs L2 tooling',
  SYSTEM_BUG: 'System bug',
  MARLIN_DATA_ISSUE: 'Data issue in MARLIN',
  OTHER: 'Other',
}

/** { value, label } options for a Select. */
export const ESCALATION_REASON_OPTIONS = ESCALATION_REASONS.map(value => ({ value, label: ESCALATION_REASON_LABEL[value] }))

export function isEscalationReason(v: unknown): v is EscalationReason {
  return typeof v === 'string' && (ESCALATION_REASONS as readonly string[]).includes(v)
}

export function escalationReasonLabel(v: string | null | undefined): string {
  return isEscalationReason(v) ? ESCALATION_REASON_LABEL[v] : 'Not set'
}
