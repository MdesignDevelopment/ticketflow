import type { IconName, Tone } from '@mdesign-solutions/ui'
import { RULES } from '@/lib/dashboard-rules'

/**
 * Why a ticket is ON_HOLD (Prisma enum `OnHoldReason`). The one mapping of reason → words, pill
 * tone/icon, hint and next action. Use it in forms, pills, the ticket page and the dashboard.
 */
export const ON_HOLD_REASONS = [
  'WAITING_PARTNER',
  'WAITING_INTERNAL',
  'WAITING_L2',
  'WAITING_MEETING',
  'SYSTEM_PROBLEM',
  'OUT_OF_SCOPE',
  'OTHER',
] as const

export type OnHoldReason = (typeof ON_HOLD_REASONS)[number]

export interface OnHoldReasonInfo {
  label: string
  tone: Tone
  icon?: IconName
  /** One line for a form hint or a dashboard tile caption. */
  hint: string
  /** Whether reminders to the partner apply (reminder clock, "Send reminder" action). */
  reminders: boolean
  /** Next action when no reminder is due. */
  action: string
}

export const ON_HOLD_REASON: Record<OnHoldReason, OnHoldReasonInfo> = {
  WAITING_PARTNER: {
    label: 'Waiting for partner input', tone: 'warning', icon: 'clock',
    hint: `Reminder after ${RULES.reminderAfterDays} business days`, reminders: true, action: 'Wait for the partner',
  },
  WAITING_INTERNAL: {
    label: 'Waiting for a colleague', tone: 'info', icon: 'users',
    hint: 'Someone in the team picks it up', reminders: false, action: 'Check with the colleague',
  },
  WAITING_L2: {
    // The engineer asked L2 a question and solves the ticket themselves; when L2 takes the ticket over, the status is ESCALATED_TO_L2 instead.
    label: 'Waiting for L2', tone: 'info', icon: 'arrow-up-right',
    hint: 'You asked L2 and will solve it yourself', reminders: false, action: 'Follow up with L2',
  },
  WAITING_MEETING: {
    label: 'Waiting for meeting', tone: 'info', icon: 'calendar',
    hint: 'Planned for a meeting with the partner or team', reminders: false, action: 'Check the meeting date',
  },
  SYSTEM_PROBLEM: {
    label: 'System problem', tone: 'danger', icon: 'triangle-alert',
    hint: 'Tool or platform issue', reminders: false, action: 'Check the system again',
  },
  OUT_OF_SCOPE: {
    label: 'Out of scope', tone: 'neutral', icon: 'arrow-right',
    hint: 'Redirect to the right team', reminders: false, action: 'Redirect to the right team',
  },
  OTHER: {
    label: 'Other', tone: 'neutral',
    hint: 'Explained in the description', reminders: false, action: 'Review the ticket',
  },
}

/** Shown for on-hold tickets put on hold before the reason existed. */
export const REASON_NOT_SET = { label: 'Reason not set', tone: 'neutral' as Tone, icon: 'circle-help' as IconName, action: 'Set the on-hold reason' }

/** { value, label } options for a Select. */
export const ON_HOLD_REASON_OPTIONS = ON_HOLD_REASONS.map(value => ({ value, label: ON_HOLD_REASON[value].label }))

export function isOnHoldReason(v: unknown): v is OnHoldReason {
  return typeof v === 'string' && (ON_HOLD_REASONS as readonly string[]).includes(v)
}

export function onHoldReasonLabel(v: string | null | undefined): string {
  return isOnHoldReason(v) ? ON_HOLD_REASON[v].label : REASON_NOT_SET.label
}
