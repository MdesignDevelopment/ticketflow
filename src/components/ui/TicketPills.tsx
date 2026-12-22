import { StatusPill, type IconName, type Tone } from '@mdesign-solutions/ui'
import { ON_HOLD_REASON, REASON_NOT_SET, isOnHoldReason } from '@/lib/on-hold-reasons'

/**
 * The one mapping of ticket status and urgency to M.Design StatusPills.
 * Use these everywhere a status or urgency is shown, so the words and tones never drift.
 */

type PillStyle = { tone: Tone; label: string; icon?: IconName }

export const TICKET_STATUS: Record<string, PillStyle> = {
  NOT_YET_STARTED: { tone: 'neutral', label: 'Not started' },
  IN_PROGRESS: { tone: 'info', label: 'In progress' },
  REOPENED: { tone: 'warning', label: 'Reopened', icon: 'refresh-cw' },
  ON_HOLD: { tone: 'warning', label: 'On hold' },
  ESCALATED_TO_L2: { tone: 'warning', label: 'Escalated to L2', icon: 'arrow-up-right' },
  DONE: { tone: 'success', label: 'Done' },
  DONE_BY_L2: { tone: 'success', label: 'Done by L2' },
}

export const URGENCY: Record<string, PillStyle> = {
  HIGH: { tone: 'danger', label: 'High', icon: 'arrow-up' },
  MEDIUM: { tone: 'warning', label: 'Medium', icon: 'minus' },
  LOW: { tone: 'neutral', label: 'Low', icon: 'arrow-down' },
  NOT_SPECIFIED: { tone: 'neutral', label: 'Not specified' },
}

/** Ordered options for filters and selects: { value, label }. */
export const TICKET_STATUS_OPTIONS = Object.entries(TICKET_STATUS).map(([value, s]) => ({ value, label: s.label }))
/** Status choices for a ticket: L2 is only listed when the ticket is already there (it is reached by an approved request). */
export const CHOOSABLE_STATUS_OPTIONS = (current: string) =>
  TICKET_STATUS_OPTIONS.filter(o => o.value !== 'ESCALATED_TO_L2' || current === 'ESCALATED_TO_L2')
export const URGENCY_OPTIONS = Object.entries(URGENCY).map(([value, s]) => ({ value, label: s.label }))

const humanize = (v: string) => v.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase())

export function statusLabel(status: string) {
  return TICKET_STATUS[status]?.label ?? humanize(status)
}

export function urgencyLabel(urgency: string) {
  return URGENCY[urgency]?.label ?? humanize(urgency)
}

export function TicketStatusPill({ status }: { status: string }) {
  const s = TICKET_STATUS[status] ?? { tone: 'neutral' as Tone, label: humanize(status) }
  return <StatusPill tone={s.tone} icon={s.icon}>{s.label}</StatusPill>
}

export function UrgencyPill({ urgency }: { urgency: string }) {
  const u = URGENCY[urgency] ?? { tone: 'neutral' as Tone, label: humanize(urgency) }
  return <StatusPill tone={u.tone} icon={u.icon}>{u.label}</StatusPill>
}

export function OnHoldReasonPill({ reason }: { reason: string | null }) {
  const r = isOnHoldReason(reason) ? ON_HOLD_REASON[reason] : REASON_NOT_SET
  return <StatusPill tone={r.tone} icon={r.icon}>{r.label}</StatusPill>
}
