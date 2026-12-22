/**
 * Pure reconstruction of a ticket's status over time from its `field = 'status'` history rows.
 * No database access: callers load the rows. Shared by the L2 dashboard and the weekly report figures.
 *
 * Reconstruction is only trustworthy for instants at or after the start of the history (the oldest
 * TicketHistory row): before that, status changes were not recorded.
 */
import { businessDaysBetween } from '@/lib/be-calendar'

/** A status change, without the ticket it belongs to. */
export interface StatusChange {
  oldValue: string | null
  newValue: string | null
  createdAt: Date
}

/** A `field = 'status'` history row. */
export interface StatusRow extends StatusChange {
  ticketId: string
}

export type RowsByTicket = Map<string, StatusRow[]>

/** The minimum a ticket must provide for `statusAt`. */
export interface StatusTicket {
  status: string
  receivedAt: Date | null
  createdAt: Date
  archivedAt: Date | null
}

/** Groups rows per ticket, oldest first. */
export function groupRows(rows: StatusRow[]): RowsByTicket {
  const map: RowsByTicket = new Map()
  for (const r of rows) {
    const list = map.get(r.ticketId)
    if (list) list.push(r)
    else map.set(r.ticketId, [r])
  }
  for (const list of map.values()) list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  return map
}

/**
 * Core of `statusAt` on plain values. The status at `at` is the new value of the last change at or before
 * `at`; with no such change it is the old value of the first later change, else the current status.
 * Null when the ticket did not exist yet (received after `at`) or was already archived. `rows` oldest first.
 */
export function statusAtInstant(
  received: Date, archivedAt: Date | null, currentStatus: string, rows: StatusChange[], at: Date,
): string | null {
  const t = at.getTime()
  if (received.getTime() > t) return null
  if (archivedAt && archivedAt.getTime() <= t) return null
  let last: StatusChange | null = null
  for (const r of rows) {
    if (r.createdAt.getTime() <= t) last = r
    else break
  }
  if (last) return last.newValue
  const firstAfter = rows[0]
  if (firstAfter) return firstAfter.oldValue ?? currentStatus
  return currentStatus
}

/**
 * The ticket's status at instant `at`, or null when it did not exist then (not yet received, or archived).
 * Only valid for `at` >= the start of the history. `rows` must be sorted oldest first.
 */
export function statusAt(ticket: StatusTicket, rows: StatusChange[], at: Date): string | null {
  return statusAtInstant(ticket.receivedAt ?? ticket.createdAt, ticket.archivedAt, ticket.status, rows, at)
}

/**
 * The periods during which a ticket sat in any of `statuses`, as [enter, leave) intervals, from its status
 * changes. A move between two statuses of the set (e.g. On hold -> Escalated to L2) stays one interval. A
 * ticket created in the set is in it from `received`. An interval still open at `until` ends at `until`;
 * changes after `until` are ignored. `rows` oldest first.
 */
export function statusIntervals(
  rows: StatusChange[], statuses: ReadonlySet<string>, received: Date, until: Date,
): Array<{ enter: Date; leave: Date }> {
  const out: Array<{ enter: Date; leave: Date }> = []
  const end = until.getTime()
  let enter: Date | null = rows.length && rows[0].oldValue != null && statuses.has(rows[0].oldValue) ? received : null
  for (const r of rows) {
    if (r.createdAt.getTime() > end) break
    const inSet = r.newValue != null && statuses.has(r.newValue)
    if (!enter && inSet) enter = r.createdAt
    else if (enter && !inSet) {
      out.push({ enter, leave: r.createdAt })
      enter = null
    }
  }
  if (enter) out.push({ enter, leave: until })
  return out
}

/** Business days spent in `statuses` between `received` and `until` (sum of the intervals' business days). */
export function businessDaysInStatuses(
  rows: StatusChange[], statuses: ReadonlySet<string>, received: Date, until: Date,
): number {
  return statusIntervals(rows, statuses, received, until)
    .reduce((sum, i) => sum + businessDaysBetween(i.enter, i.leave), 0)
}
