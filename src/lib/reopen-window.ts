import { addBusinessDays, brusselsEndOfDay } from '@/lib/be-calendar'
import { brusselsYmd } from '@/lib/time-frames'

/** Statuses a ticket can be reopened from. */
export const SOLVED_STATUSES = ['DONE', 'DONE_BY_L2'] as const

interface SolvedDates {
  solvedAt: Date | null
  actualEnd: Date | null
}

/**
 * End of the reopen window: 23:59:59.999 Brussels of the `windowDays`-th business day after the
 * solved day (Brussels day of `solvedAt`, or of `actualEnd` when there is no `solvedAt`).
 * Null when the ticket has no solved day.
 */
export function reopenWindowEnd(t: SolvedDates, windowDays: number): Date | null {
  const solved = t.solvedAt ?? t.actualEnd
  if (!solved) return null
  return brusselsEndOfDay(addBusinessDays(brusselsYmd(solved), windowDays))
}

export type CanReopen =
  | { ok: true; until: Date }
  | { ok: false; reason: 'not-solved' | 'window-ended' | 'no-solved-date'; endedOn?: Date }

/** Whether a ticket can be reopened at `now`. */
export function canReopen(
  t: SolvedDates & { status: string },
  now: Date,
  windowDays: number,
): CanReopen {
  if (!(SOLVED_STATUSES as readonly string[]).includes(t.status)) return { ok: false, reason: 'not-solved' }
  const end = reopenWindowEnd(t, windowDays)
  if (!end) return { ok: false, reason: 'no-solved-date' }
  if (now.getTime() > end.getTime()) return { ok: false, reason: 'window-ended', endedOn: end }
  return { ok: true, until: end }
}

/** ISO string of the end of the reopen window when the ticket can be reopened now, else null. For client props. */
export function reopenUntilIso(
  t: SolvedDates & { status: string },
  now: Date,
  windowDays: number,
): string | null {
  const r = canReopen(t, now, windowDays)
  return r.ok ? r.until.toISOString() : null
}
