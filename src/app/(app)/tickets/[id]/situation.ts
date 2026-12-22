/**
 * Where a ticket stands right now, for the ticket page: one situation per ticket (new, waiting for the partner,
 * at L2, back from L2, solved, closed…), its pills, and the day strip of its status card.
 * Pure: no database access. The page loads the ticket and its status history and passes them in.
 * The rules are the Daily operations ones (reminder clock, back from L2, reopen window), with the same settings.
 */
import type { IconName, Tone } from '@mdesign-solutions/ui'
import { addBusinessDays, businessDaysBetween, nextBusinessDay, type Ymd } from '@/lib/be-calendar'
import { brusselsYmd } from '@/lib/time-frames'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { reopenWindowEnd } from '@/lib/reopen-window'
import { ON_HOLD_REASON, REASON_NOT_SET, isOnHoldReason } from '@/lib/on-hold-reasons'
import type { StatusChange } from '@/lib/status-history'

// ─── Day strip ───────────────────────────────────────────────────────────────────────────────────────

/** The look of a day cell; each strip's legend says what a kind means there. */
export type CellKind = 'empty' | 'teal' | 'strong' | 'sand' | 'flag'

export interface StripDay {
  type: 'day'
  ymd: Ymd
  kind: CellKind
  /** Word inside the cell ("Opened", "Due", "Today"…). */
  label?: string
  today: boolean
}

/** Business days left out between two shown days. */
export interface StripGap {
  type: 'gap'
  hidden: number
}

export type StripCell = StripDay | StripGap

export interface LegendItem {
  kind: CellKind
  label: string
}

/** Most day cells a strip shows; longer spans fold their quiet stretches into gap cells. */
export const MAX_CELLS = 8

/** Business days from `from` (or the next business day) to `to`, inclusive. */
export function businessDayList(from: Ymd, to: Ymd): Ymd[] {
  const out: Ymd[] = []
  for (let d = nextBusinessDay(from); d <= to; d = addBusinessDays(d, 1)) out.push(d)
  return out
}

/**
 * Keeps every anchor day (and the first and last day), then their neighbours until `max` days are shown;
 * the days in between become gap cells.
 */
export function compressDays(days: StripDay[], anchors: ReadonlySet<Ymd>, max = MAX_CELLS): StripCell[] {
  if (days.length <= max) return days
  const keep = new Set<number>([0, days.length - 1])
  days.forEach((d, i) => { if (anchors.has(d.ymd)) keep.add(i) })
  // Grow around the anchors, later neighbours first (what comes next matters more than what led here).
  const seeds = [...keep].sort((a, b) => a - b)
  for (let step = 1; keep.size < max && step < days.length; step++) {
    for (const i of seeds) {
      for (const j of [i + step, i - step]) {
        if (keep.size >= max) break
        if (j >= 0 && j < days.length) keep.add(j)
      }
    }
  }
  const idx = [...keep].sort((a, b) => a - b)
  const out: StripCell[] = []
  idx.forEach((i, k) => {
    if (k > 0 && i - idx[k - 1] > 1) out.push({ type: 'gap', hidden: i - idx[k - 1] - 1 })
    out.push(days[i])
  })
  return out
}

const later = (a: Ymd, b: Ymd) => (a > b ? a : b)

/** "Wed 16 Dec" for a yyyy-mm-dd day (noon UTC keeps it on the same Brussels day). */
export function dayText(ymd: Ymd): string {
  return formatWeekdayDayMonth(new Date(`${ymd}T12:00:00Z`))
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const bd = (n: number) => plural(n, 'business day')

// ─── Strips ──────────────────────────────────────────────────────────────────────────────────────────

export interface Strip {
  cells: StripCell[]
  legend: LegendItem[]
  caption: string
}

/** Received → due day (the promise) → two days after, or today and the next day when late. */
export function promiseStrip(startDay: Ymd, startLabel: string, promiseDays: number, today: Ymd): Strip & { dueDay: Ymd; late: number; left: number } {
  const start = nextBusinessDay(startDay)
  const due = addBusinessDays(start, promiseDays)
  const end = later(addBusinessDays(due, 2), addBusinessDays(today, 1))
  const days: StripDay[] = businessDayList(start, end).map(ymd => {
    const isToday = ymd === today
    const kind: CellKind = ymd <= due ? 'teal' : ymd <= today ? 'flag' : 'empty'
    let label: string | undefined
    if (ymd === start) label = isToday ? `${startLabel} today` : startLabel
    else if (ymd === due) label = isToday ? 'Due today' : 'Due'
    else if (isToday) label = 'Today'
    return { type: 'day', ymd, kind, label, today: isToday }
  })
  const late = today > due ? businessDayList(addBusinessDays(due, 1), today).length : 0
  const left = today < due ? businessDayList(addBusinessDays(today, 1), due).length : 0
  const legend: LegendItem[] = [{ kind: 'teal', label: 'Within promise' }]
  if (late > 0) legend.push({ kind: 'flag', label: 'Late' })
  legend.push({ kind: 'empty', label: 'After the due day' })
  const status = late > 0 ? `${bd(late)} over the promise.` : left > 0 ? `${bd(left)} left.` : 'Due today.'
  return {
    cells: compressDays(days, new Set([start, due, today])),
    legend,
    caption: `${status} Business days, weekends skipped.`,
    dueDay: due,
    late,
    left,
  }
}

/** The reminder clock: asked (or last reminded) → the reminder day → two days after (or today and the next). */
export function waitingStrip(clockDay: Ymd, clockLabel: string, reminderAfterDays: number, today: Ymd): Strip & { remindDay: Ymd } {
  const start = nextBusinessDay(clockDay)
  const remind = addBusinessDays(start, reminderAfterDays)
  const end = later(addBusinessDays(remind, 2), addBusinessDays(today, 1))
  const days: StripDay[] = businessDayList(start, end).map(ymd => {
    const isToday = ymd === today
    // The reminder stays due from its day until it is sent (today included).
    const kind: CellKind = ymd < remind ? 'empty' : ymd === remind || ymd <= today ? 'strong' : 'sand'
    let label: string | undefined
    if (ymd === start) label = clockLabel
    else if (ymd === remind) label = 'Remind'
    else if (isToday) label = 'Today'
    return { type: 'day', ymd, kind, label, today: isToday }
  })
  return {
    cells: compressDays(days, new Set([start, remind, today])),
    legend: [{ kind: 'empty', label: 'Waiting' }, { kind: 'strong', label: 'Reminder due' }],
    caption: `Reminder after ${bd(reminderAfterDays)}.`,
    remindDay: remind,
  }
}

/** On hold for another reason: since when, up to two days ahead. */
export function sinceStrip(startDay: Ymd, startLabel: string, legendLabel: string, today: Ymd, caption: string): Strip {
  const start = nextBusinessDay(startDay)
  const end = addBusinessDays(later(start, today), 2)
  const days: StripDay[] = businessDayList(start, end).map(ymd => {
    const isToday = ymd === today
    const label = ymd === start ? startLabel : isToday ? 'Today' : undefined
    return { type: 'day', ymd, kind: ymd <= today ? 'empty' : 'sand', label, today: isToday }
  })
  return { cells: compressDays(days, new Set([start, today])), legend: [{ kind: 'empty', label: legendLabel }], caption }
}

/** Returned by L2 → flagged once nothing changed for more than `unansweredDays` → two days after. */
export function returnedStrip(returnDay: Ymd, unansweredDays: number, today: Ymd): Strip & { flagDay: Ymd; flagged: boolean } {
  const start = nextBusinessDay(returnDay)
  const flagDay = addBusinessDays(start, unansweredDays + 1)
  const end = later(addBusinessDays(flagDay, 2), addBusinessDays(today, 2))
  const days: StripDay[] = businessDayList(start, end).map(ymd => {
    const isToday = ymd === today
    const kind: CellKind = ymd < flagDay ? 'empty' : ymd === flagDay || ymd <= today ? 'flag' : 'sand'
    let label: string | undefined
    if (ymd === start) label = 'Back'
    else if (ymd === flagDay) label = 'Flagged'
    else if (isToday) label = 'Today'
    return { type: 'day', ymd, kind, label, today: isToday }
  })
  return {
    cells: compressDays(days, new Set([start, flagDay, today])),
    legend: [{ kind: 'empty', label: 'Quiet' }, { kind: 'flag', label: 'Flagged' }],
    caption: `Flagged after ${bd(unansweredDays)} without a change.`,
    flagDay,
    flagged: today >= flagDay,
  }
}

/** "Solved in 6 business days, 3 over the promise." */
export function resolutionSentence(receivedAt: Date, solvedAt: Date, promiseDays: number): string {
  const days = businessDaysBetween(receivedAt, solvedAt)
  const over = days - promiseDays
  const promise = over > 0 ? `${over} over the promise` : 'within promise'
  return days === 0 ? `Solved the day it arrived, ${promise}.` : `Solved in ${bd(days)}, ${promise}.`
}

/** Solved → the reopen window → the day it closes. */
export function reopenStrip(solvedDay: Ymd, windowDays: number, today: Ymd, caption: string): Strip & { lastOpenDay: Ymd; closedDay: Ymd } {
  const start = nextBusinessDay(solvedDay)
  const lastOpen = addBusinessDays(start, windowDays)
  const closed = addBusinessDays(lastOpen, 1)
  const days: StripDay[] = businessDayList(start, addBusinessDays(closed, 1)).map(ymd => {
    const isToday = ymd === today
    let label: string | undefined
    if (ymd === start) label = isToday ? 'Solved today' : 'Solved'
    else if (ymd === closed) label = 'Closed'
    else if (isToday) label = 'Today'
    return { type: 'day', ymd, kind: ymd <= lastOpen ? 'teal' : 'sand', label, today: isToday }
  })
  return {
    cells: compressDays(days, new Set([start, lastOpen, closed, today])),
    legend: [{ kind: 'teal', label: 'Can be reopened' }, { kind: 'sand', label: 'Closed' }],
    caption,
    lastOpenDay: lastOpen,
    closedDay: closed,
  }
}

/** The whole life of a closed ticket: received → solved (within / over the promise) → reopen window → closed. */
export function outcomeStrip(receivedDay: Ymd, solvedDay: Ymd, promiseDays: number, windowDays: number, caption: string): Strip & { closedDay: Ymd } {
  const start = nextBusinessDay(receivedDay)
  const solved = later(nextBusinessDay(solvedDay), start)
  const due = addBusinessDays(start, promiseDays)
  const lastOpen = addBusinessDays(solved, windowDays)
  const closed = addBusinessDays(lastOpen, 1)
  let over = false
  const days: StripDay[] = businessDayList(start, closed).map(ymd => {
    let kind: CellKind
    if (ymd <= solved) {
      kind = ymd <= due ? 'teal' : 'flag'
      if (kind === 'flag') over = true
    } else kind = ymd === closed ? 'sand' : 'empty'
    let label: string | undefined
    if (ymd === start) label = ymd === solved ? 'Opened, solved' : 'Opened'
    else if (ymd === solved) label = 'Solved'
    else if (ymd === closed) label = 'Closed'
    return { type: 'day', ymd, kind, label, today: false }
  })
  const legend: LegendItem[] = [{ kind: 'teal', label: 'Within promise' }]
  if (over) legend.push({ kind: 'flag', label: 'Over the promise' })
  legend.push({ kind: 'empty', label: 'Reopen window' }, { kind: 'sand', label: 'Closed' })
  return {
    cells: compressDays(days, new Set([start, due < solved ? due : start, solved, closed])),
    legend,
    caption,
    closedDay: closed,
  }
}

// ─── L2 scale ────────────────────────────────────────────────────────────────────────────────────────

export interface L2Scale {
  ageDays: number
  short: number
  long: number
  max: number
}

/** The 0 → max scale of business days at L2: at least 30, always a little past today. */
export function l2Scale(ageDays: number, short: number, long: number): L2Scale {
  const max = Math.max(30, Math.ceil((Math.max(ageDays, long) + 3) / 10) * 10)
  return { ageDays, short, long, max }
}

// ─── Situation ───────────────────────────────────────────────────────────────────────────────────────

export interface Pill {
  tone: Tone
  icon?: IconName
  label: string
}

export type SituationKind =
  | 'new' | 'inProgress' | 'reopened'
  | 'waitingPartner' | 'onHold'
  | 'atL2' | 'backFromL2'
  | 'solved' | 'closed'

interface Base {
  /** The status pill of the header. */
  pill: Pill
  /** A second pill: the next date or deadline. */
  subPill?: Pill
  /** Status card title. */
  title: string
}

export type Situation =
  | (Base & { kind: 'new' | 'inProgress' | 'reopened'; strip: Strip })
  | (Base & { kind: 'waitingPartner'; strip: Strip; partner: string })
  | (Base & { kind: 'onHold'; strip: Strip })
  | (Base & { kind: 'atL2'; scale: L2Scale; caption: string })
  | (Base & { kind: 'backFromL2'; strip: Strip; returnedDay: Ymd; flagged: boolean })
  | (Base & { kind: 'solved'; strip: Strip; reopenUntilDay: Ymd })
  | (Base & { kind: 'closed'; strip: Strip | null; closedDay: Ymd | null })

export interface SituationSettings {
  promiseDays: number
  reminderAfterDays: number
  reopenWindowDays: number
  l2ReturnedUnansweredDays: number
  l2AgeEdgeShort: number
  l2AgeEdgeLong: number
}

export interface SituationInput {
  status: string
  onHoldReason: string | null
  receivedAt: Date
  onHoldAt: Date | null
  lastReminderAt: Date | null
  updatedAt: Date
  solvedAt: Date | null
  actualEnd: Date | null
  firstReplyAt: Date | null
  /** Who waits for our answer: the subcontractor, else the design partner. */
  partner: string
  /** This ticket's `field = 'status'` history rows, oldest first. */
  statusRows: StatusChange[]
  /** When the ticket went to L2 (only read at L2); `known` false = before the history started. */
  escalatedAt?: { at: Date; known: boolean }
  now: Date
  settings: SituationSettings
}

const OPEN = new Set(['NOT_YET_STARTED', 'IN_PROGRESS', 'REOPENED'])
const SOLVED = new Set(['DONE', 'DONE_BY_L2'])

/** "Confirmation sent Mon 14 Dec, within promise." or "No confirmation recorded." */
export function confirmationSentence(receivedAt: Date, firstReplyAt: Date | null, promiseDays: number): string {
  if (!firstReplyAt) return 'No confirmation recorded.'
  const days = businessDaysBetween(receivedAt, firstReplyAt)
  const over = days - promiseDays
  return `Confirmation sent ${formatWeekdayDayMonth(firstReplyAt)}, ${over > 0 ? `${over} over the promise` : 'within promise'}.`
}

function promisePills(late: number, left: number, dueDay: Ymd): Pill {
  if (late > 0) return { tone: 'danger', icon: 'clock', label: `${plural(late, 'day')} over the promise` }
  if (left === 0) return { tone: 'warning', icon: 'calendar', label: 'Due today' }
  return { tone: 'neutral', icon: 'calendar', label: `Due ${dayText(dueDay)}` }
}

export function ticketSituation(t: SituationInput): Situation {
  const s = t.settings
  const today = brusselsYmd(t.now)
  const rows = t.statusRows
  const last = rows.length ? rows[rows.length - 1] : null
  const lastInto = (status: string) => [...rows].reverse().find(r => r.newValue === status)?.createdAt ?? null

  // Solved: reopen window open, or closed.
  if (SOLVED.has(t.status)) {
    const solved = t.solvedAt ?? t.actualEnd
    const solvedLabel = t.status === 'DONE_BY_L2' ? 'Solved by L2' : 'Solved'
    if (!solved) {
      return { kind: 'closed', pill: { tone: 'success', icon: 'check', label: 'Closed' }, title: 'Outcome', strip: null, closedDay: null }
    }
    const end = reopenWindowEnd({ solvedAt: t.solvedAt, actualEnd: t.actualEnd }, s.reopenWindowDays)
    const caption = resolutionSentence(t.receivedAt, solved, s.promiseDays)
    if (end && t.now.getTime() <= end.getTime()) {
      const strip = reopenStrip(brusselsYmd(solved), s.reopenWindowDays, today, caption)
      return {
        kind: 'solved',
        pill: { tone: 'success', icon: 'circle-check', label: solvedLabel },
        subPill: { tone: 'neutral', icon: 'refresh-cw', label: `Reopenable until ${dayText(strip.lastOpenDay)}` },
        title: 'Reopen window',
        strip,
        reopenUntilDay: strip.lastOpenDay,
      }
    }
    const strip = outcomeStrip(brusselsYmd(t.receivedAt), brusselsYmd(solved), s.promiseDays, s.reopenWindowDays, caption)
    return { kind: 'closed', pill: { tone: 'success', icon: 'check', label: 'Closed' }, title: 'Outcome', strip, closedDay: strip.closedDay }
  }

  // At L2.
  if (t.status === 'ESCALATED_TO_L2') {
    const since = t.escalatedAt ?? { at: lastInto('ESCALATED_TO_L2') ?? t.receivedAt, known: true }
    const age = businessDaysBetween(since.at, t.now)
    const scale = l2Scale(age, s.l2AgeEdgeShort, s.l2AgeEdgeLong)
    const sinceDay = brusselsYmd(since.at)
    const oldFrom = addBusinessDays(nextBusinessDay(sinceDay), s.l2AgeEdgeLong + 1)
    const caption = since.known
      ? `Escalated ${dayText(sinceDay)}. ${age > s.l2AgeEdgeLong ? `Old since ${dayText(oldFrom)}.` : `Counts as old from ${dayText(oldFrom)}.`}`
      : `Escalated before the history started, at least ${bd(age)} ago.`
    const tone: Tone = age > s.l2AgeEdgeLong ? 'danger' : age >= s.l2AgeEdgeShort ? 'warning' : 'neutral'
    return {
      kind: 'atL2',
      pill: { tone: 'info', icon: 'arrow-up-right', label: 'At L2' },
      subPill: { tone, icon: 'clock', label: `${since.known ? '' : 'Over '}${bd(age)}` },
      title: 'Time at L2',
      scale,
      caption,
    }
  }

  // Waiting: on hold.
  if (t.status === 'ON_HOLD') {
    const since = t.onHoldAt ?? lastInto('ON_HOLD') ?? t.updatedAt
    if (t.onHoldReason === 'WAITING_PARTNER') {
      const reminded = !!t.lastReminderAt && t.lastReminderAt > since
      const clock = reminded ? t.lastReminderAt! : since
      const strip = waitingStrip(brusselsYmd(clock), reminded ? 'Reminded' : 'Asked', s.reminderAfterDays, today)
      strip.caption = `${confirmationSentence(t.receivedAt, t.firstReplyAt, s.promiseDays)} ${strip.caption}`
      const subPill: Pill = today < strip.remindDay
        ? { tone: 'neutral', icon: 'bell', label: `Reminder on ${dayText(strip.remindDay)}` }
        : { tone: 'danger', icon: 'bell', label: today === strip.remindDay ? 'Reminder due today' : 'Reminder overdue' }
      return {
        kind: 'waitingPartner',
        pill: { tone: 'warning', icon: 'clock', label: `Waiting for ${t.partner}` },
        subPill,
        title: 'Waiting for partner input',
        strip,
        partner: t.partner,
      }
    }
    const r = isOnHoldReason(t.onHoldReason) ? ON_HOLD_REASON[t.onHoldReason] : REASON_NOT_SET
    const waited = businessDaysBetween(since, t.now)
    return {
      kind: 'onHold',
      pill: { tone: r.tone, icon: r.icon, label: r.label },
      subPill: { tone: 'neutral', icon: 'clock', label: `On hold ${bd(waited)}` },
      title: 'On hold',
      strip: sinceStrip(brusselsYmd(since), 'On hold', 'On hold', today, `Next: ${r.action.charAt(0).toLowerCase()}${r.action.slice(1)}.`),
    }
  }

  // Back from L2: the last status change was the return from L2 (Daily operations rule).
  if (OPEN.has(t.status) && last?.oldValue === 'ESCALATED_TO_L2') {
    const strip = returnedStrip(brusselsYmd(last.createdAt), s.l2ReturnedUnansweredDays, today)
    return {
      kind: 'backFromL2',
      pill: strip.flagged
        ? { tone: 'danger', icon: 'triangle-alert', label: 'Back from L2, not answered' }
        : { tone: 'info', icon: 'arrow-left', label: 'Back from L2' },
      title: 'Since L2 returned it',
      strip,
      returnedDay: brusselsYmd(last.createdAt),
      flagged: strip.flagged,
    }
  }

  // Reopened: the promise starts again on the day it was reopened.
  if (t.status === 'REOPENED') {
    const reopenedAt = lastInto('REOPENED') ?? t.updatedAt
    const strip = promiseStrip(brusselsYmd(reopenedAt), 'Reopened', s.promiseDays, today)
    return {
      kind: 'reopened',
      pill: { tone: 'warning', icon: 'refresh-cw', label: 'Reopened' },
      subPill: promisePills(strip.late, strip.left, strip.dueDay),
      title: 'Since it was reopened',
      strip,
    }
  }

  const strip = promiseStrip(brusselsYmd(t.receivedAt), 'Opened', s.promiseDays, today)
  const isNew = t.status === 'NOT_YET_STARTED'
  return {
    kind: isNew ? 'new' : 'inProgress',
    pill: isNew ? { tone: 'info', label: 'New' } : { tone: 'info', icon: 'clock', label: 'In progress' },
    subPill: promisePills(strip.late, strip.left, strip.dueDay),
    title: `Against the ${s.promiseDays}-day promise`,
    strip,
  }
}
