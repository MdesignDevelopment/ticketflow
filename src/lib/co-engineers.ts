/**
 * Co-engineers: who works on a ticket besides its owner.
 *
 * - The owner (`Ticket.engineerId`) is the engineer the ticket belongs to from the start, and stays the owner.
 *   When the owner is away or stuck, an admin adds a co-engineer, or the owner asks for help
 *   (`helpRequestedAt`) and another engineer joins.
 * - Admins and the owner add or remove co-engineers and ask for help; other engineers can only join a ticket that asks
 *   for help. A co-engineer can withdraw from an open ticket (stop being a co-engineer).
 * - Credit: a solved ticket counts for whoever marked it solved (`solvedById`). Tickets solved before this existed
 *   have no `solvedById` and stay credited to the owner. Open tickets always count for the owner.
 */
import { Prisma } from '@prisma/client'

export const isSolvedStatus = (status: string | null | undefined) => status === 'DONE' || status === 'DONE_BY_L2'

/** The engineer a ticket's figures are credited to: the solver of a solved ticket, else the owner. */
export function creditedEngineerId(t: { status: string; engineerId: string; solvedById?: string | null }): string {
  return isSolvedStatus(t.status) ? (t.solvedById ?? t.engineerId) : t.engineerId
}

/** The same rule in SQL, for a "Ticket" aliased `t`. */
export const CREDITED_ENGINEER_SQL = Prisma.sql`(CASE WHEN t.status::text IN ('DONE','DONE_BY_L2') THEN COALESCE(t."solvedById", t."engineerId") ELSE t."engineerId" END)`

/** Admins and the ticket's owner manage its co-engineers and its help request. */
export function canManageCoEngineers(user: { id?: string | null; role?: string | null }, ticket: { engineerId: string }): boolean {
  return user.role === 'ADMIN' || (!!user.id && user.id === ticket.engineerId)
}

/** A co-engineer can withdraw from an open ticket; once it is solved, who took part is on record and stays. */
export function canWithdraw(user: { id?: string | null }, ticket: { status: string; coEngineerIds: string[] }): boolean {
  return !!user.id && ticket.coEngineerIds.includes(user.id) && !isSolvedStatus(ticket.status)
}

/** Engineers (and admins) can join a ticket that asks for help, unless they own it or are on it already. */
export function canJoin(
  user: { id?: string | null; role?: string | null },
  ticket: { engineerId: string; helpRequestedAt: Date | string | null; coEngineerIds: string[] },
): boolean {
  if (!user.id || (user.role !== 'ENGINEER' && user.role !== 'ADMIN')) return false
  return !!ticket.helpRequestedAt && user.id !== ticket.engineerId && !ticket.coEngineerIds.includes(user.id)
}

/** Body value → distinct co-engineer ids, without the owner. Null when the value isn't a list of ids. */
export function parseCoEngineerIds(value: unknown, ownerId: string): string[] | null {
  if (!Array.isArray(value) || !value.every(v => typeof v === 'string')) return null
  return [...new Set(value.map(v => v.trim()).filter(v => v && v !== ownerId))]
}

/** Ids as stored in a TicketHistory row: sorted and comma-joined, null when empty. */
export const idsForHistory = (ids: string[]) => (ids.length ? [...ids].sort().join(',') : null)

/** "Ann", "Ann and Bob", "Ann, Bob and Cy". */
export function namesText(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
