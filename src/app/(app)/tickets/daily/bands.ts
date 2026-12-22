import type { IconName, Tone } from '@mdesign-solutions/ui'
import type { DailyOpsSettings, QueueTicket } from './types'

/**
 * Triage bands of the Daily operations queue. Each ticket sits in ONE band, the one of its most severe reason
 * (QueueTicket.rank); the band header says why, so rows carry no reason tags. Empty bands are not rendered.
 */
export type BandKey = 'urgent' | 'answerDue' | 'late' | 'reminder' | 'returned' | 'waiting'

export interface Band {
  key: BandKey
  /** The triage label in the header (StatusPill). */
  pill: { tone: Tone; icon: IconName; label: string }
  /** h3, e.g. "Urgent, not picked up". */
  title: string
  /** The rule, stated where it applies. */
  rule: string
  density: 'default' | 'compact'
  tickets: QueueTicket[]
}

const plural = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`
const bd = (n: number) => plural(n, 'business day', 'business days')

const BAND_OF_RANK: Record<number, BandKey> = { 0: 'urgent', 1: 'urgent', 2: 'answerDue', 3: 'late', 4: 'reminder', 5: 'returned', 6: 'waiting' }
const ORDER: BandKey[] = ['urgent', 'answerDue', 'late', 'reminder', 'returned', 'waiting']

/** Split the queue (already sorted by rank, then oldest) into the non-empty bands, most severe first. */
export function buildBands(tickets: QueueTicket[], s: DailyOpsSettings): Band[] {
  const groups = new Map<BandKey, QueueTicket[]>()
  for (const t of tickets) {
    const key = BAND_OF_RANK[t.rank] ?? 'waiting'
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  const bands: Band[] = []
  for (const key of ORDER) {
    const list = groups.get(key)
    if (!list?.length) continue
    bands.push(describe(key, list, s))
  }
  return bands
}

function describe(key: BandKey, tickets: QueueTicket[], s: DailyOpsSettings): Band {
  switch (key) {
    case 'urgent': {
      const overdue = tickets.some(t => t.urgentOverdue)
      return {
        key, tickets, density: 'default',
        pill: overdue ? { tone: 'danger', icon: 'x', label: 'Overdue' } : { tone: 'warning', icon: 'clock', label: 'Today' },
        title: 'Urgent, not picked up',
        rule: 'Start on the day it arrives',
      }
    }
    case 'answerDue':
      return {
        key, tickets, density: 'default',
        pill: { tone: 'warning', icon: 'message-square', label: 'Answer due' },
        title: 'Partner answer due',
        rule: `No change for over ${bd(s.l2ReturnedUnansweredDays)} since L2 sent it back`,
      }
    case 'late':
      return {
        key, tickets, density: 'default',
        pill: { tone: 'warning', icon: 'clock', label: 'Late' },
        title: `Over ${bd(s.agingEdgeHigh)}`,
        rule: 'Oldest first',
      }
    case 'reminder':
      return {
        key, tickets, density: 'default',
        pill: { tone: 'warning', icon: 'bell', label: 'Reminder due' },
        title: 'Waiting for the partner',
        rule: `No reminder for ${bd(s.reminderAfterDays)} or more`,
      }
    case 'returned':
      return {
        key, tickets, density: 'default',
        pill: { tone: 'info', icon: 'arrow-left', label: 'Back from L2' },
        title: 'Partner not answered yet',
        rule: 'Answer the partner with what L2 said',
      }
    case 'waiting':
      return {
        key, tickets, density: 'compact',
        pill: { tone: 'neutral', icon: 'clock', label: 'Waiting' },
        title: `Not started, up to ${bd(s.agingEdgeHigh)}`,
        rule: 'Get them started',
      }
  }
}

/** Age as shown in a row (visible, short) and as read by a screen reader (full words). */
export function ageText(t: Pick<QueueTicket, 'ageDays' | 'waitingHours'>): { short: string; full: string } {
  if (t.ageDays === 0) return { short: `${t.waitingHours} h`, full: plural(t.waitingHours, 'hour', 'hours') }
  return { short: `${t.ageDays} d`, full: bd(t.ageDays) }
}

/**
 * The "Clear" phrases: categories with nothing waiting, in a fixed order. The first phrase keeps its capital, the
 * others are lower-case so the line reads as one sentence: "Inbox empty · no reminder due".
 */
export function clearPhrases(c: { notStarted: number; urgent: number; old: number; reminder: number; returned: number; closing: number }, s: DailyOpsSettings): string[] {
  const out: Array<[boolean, string]> = [
    [c.notStarted === 0, 'Inbox empty'],
    [c.urgent === 0, 'No urgent ticket waiting'],
    [c.old === 0, `No ticket over ${bd(s.agingEdgeHigh)}`],
    [c.reminder === 0, 'No reminder due'],
    [c.returned === 0, 'No L2 return to answer'],
    [c.closing === 0, 'No reopen window closes tonight'],
  ]
  return out.filter(([zero]) => zero).map(([, text], i) => (i === 0 || text.startsWith('Inbox') ? text : text[0].toLowerCase() + text.slice(1)))
}
