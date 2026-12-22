/**
 * Engineer availability: periods an engineer is away (on leave, or working on a project) and so can't
 * be assigned tickets. Days are Brussels calendar days written yyyy-mm-dd, both ends included.
 * Pure helpers here; the database side is in availability.server.ts.
 */

export type AwayKind = 'LEAVE' | 'PROJECT'

export const AWAY_KIND_OPTIONS: { value: AwayKind; label: string }[] = [
  { value: 'LEAVE', label: 'On leave' },
  { value: 'PROJECT', label: 'Working on a project' },
]

export const NOTE_MAX = 200
/** Longest period one entry may cover. */
export const MAX_DAYS = 366

export interface AwayPeriod {
  kind: AwayKind
  /** yyyy-mm-dd */
  start: string
  /** yyyy-mm-dd, included */
  end: string
}

const YMD = /^\d{4}-\d{2}-\d{2}$/

/** A real calendar day written yyyy-mm-dd. */
export function isYmd(v: unknown): v is string {
  if (typeof v !== 'string' || !YMD.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

const dayNumber = (ymd: string) => Math.round(new Date(`${ymd}T00:00:00Z`).getTime() / 86_400_000)

/** A @db.Date value (UTC midnight) as yyyy-mm-dd. */
export const dateToYmd = (d: Date) => d.toISOString().slice(0, 10)
/** yyyy-mm-dd as the Date Prisma stores in a @db.Date column. */
export const ymdToDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`)

export type ParsedPeriod =
  | { ok: true; kind: AwayKind; start: string; end: string; note: string | null }
  | { ok: false; error: string }

/**
 * Checks a new period from a request body against today and the user's other periods
 * (current and upcoming ones; a period may not overlap another).
 */
export function parsePeriod(body: unknown, today: string, existing: AwayPeriod[]): ParsedPeriod {
  const b = (body ?? {}) as Record<string, unknown>
  if (b.kind !== 'LEAVE' && b.kind !== 'PROJECT') return { ok: false, error: 'Choose what you are doing: on leave or on a project.' }
  if (!isYmd(b.start) || !isYmd(b.end)) return { ok: false, error: 'Give the first and the last day.' }
  const start = b.start
  const end = b.end
  if (end < start) return { ok: false, error: 'The last day must be on or after the first day.' }
  if (end < today) return { ok: false, error: 'This period is already over.' }
  if (dayNumber(end) - dayNumber(start) + 1 > MAX_DAYS) return { ok: false, error: `A period can be at most ${MAX_DAYS} days long.` }
  let note: string | null = null
  if (b.note != null && b.note !== '') {
    if (typeof b.note !== 'string') return { ok: false, error: 'The note must be text.' }
    note = b.note.trim() || null
    if (note && note.length > NOTE_MAX) return { ok: false, error: `Keep the note under ${NOTE_MAX} characters.` }
  }
  const clash = existing.find(p => p.start <= end && start <= p.end)
  if (clash) return { ok: false, error: `This overlaps a period you already set (${formatYmd(clash.start)} – ${formatYmd(clash.end)}).` }
  return { ok: true, kind: b.kind, start, end, note }
}

/** The period covering `day`, if any. */
export function periodOn<T extends AwayPeriod>(periods: T[], day: string): T | null {
  return periods.find(p => p.start <= day && day <= p.end) ?? null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "3 Jan 2027" */
export function formatYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

/** "On leave until 3 Jan 2027" / "On a project until 3 Jan 2027" */
export function awayLabel(p: Pick<AwayPeriod, 'kind' | 'end'>): string {
  return `${p.kind === 'LEAVE' ? 'On leave' : 'On a project'} until ${formatYmd(p.end)}`
}

/** "On leave from 24 Dec 2026" / "On a project from 24 Dec 2026": a period that hasn't started yet. */
export function upcomingLabel(p: Pick<AwayPeriod, 'kind' | 'start'>): string {
  return `${p.kind === 'LEAVE' ? 'On leave' : 'On a project'} from ${formatYmd(p.start)}`
}

/** The error an assignment gets when the engineer is away. */
export function awayError(name: string, p: Pick<AwayPeriod, 'kind' | 'end'>): string {
  return `${name} is ${p.kind === 'LEAVE' ? 'on leave' : 'on a project'} until ${formatYmd(p.end)} and can't be assigned tickets.`
}

/**
 * Picker option for an engineer: an engineer who is away is shown with the reason and can't be picked,
 * unless they already hold the value (existing tickets keep their owner).
 */
export function engineerOption(e: { id: string; name: string; away?: string | null }, currentIds: string[] = []) {
  const blocked = !!e.away && !currentIds.includes(e.id)
  return { value: e.id, label: e.away ? `${e.name} · ${e.away}` : e.name, disabled: blocked || undefined }
}
