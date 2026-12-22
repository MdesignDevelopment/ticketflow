import { businessDaysBetween, brusselsEndOfDay } from '@/lib/be-calendar'
import { brusselsYmd } from '@/lib/time-frames'

export interface DrilldownRow {
  id: string
  ticketNumber: string
  partner: string
  topic: string | null
  owner: string
  status: string
  /** ISO instant. */
  receivedAt: string
  /** Business days (Belgian calendar) from received to solved, or to now while open. */
  ageDays: number
}

export interface DrilldownTicket {
  id: string
  ticketNumber: string
  designPartner: string
  issueTopic: string | null
  status: string
  engineer: { name: string } | null
  receivedAt: Date | null
  createdAt: Date
  solvedAt: Date | null
  actualEnd: Date | null
}

/**
 * One ticket as a drill-down row. Age stops at the solve date for DONE / DONE_BY_L2 tickets.
 * actualEnd is a date stored as 00:00 UTC or as Brussels midnight (23:00/22:00 UTC the day before): its Brussels day is right for both.
 */
export function toDrilldownRow(t: DrilldownTicket, now: Date): DrilldownRow {
  const received = t.receivedAt ?? t.createdAt
  let end = now
  if (t.status === 'DONE' || t.status === 'DONE_BY_L2') {
    end = t.solvedAt ?? (t.actualEnd ? brusselsEndOfDay(brusselsYmd(t.actualEnd)) : now)
  }
  const topic = t.issueTopic?.trim()
  return {
    id: t.id,
    ticketNumber: t.ticketNumber,
    partner: t.designPartner,
    topic: topic ? topic : null,
    owner: t.engineer?.name ?? '',
    status: t.status,
    receivedAt: received.toISOString(),
    ageDays: businessDaysBetween(received, end),
  }
}
