/** Serialisable contract of the "Daily operations" tab (ISO strings and numbers only). */

export const OPEN_STATUSES = ['NOT_YET_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'] as const
export type OpenStatus = (typeof OPEN_STATUSES)[number]

export interface NotStartedTicket {
  id: string
  ticketNumber: string
  partner: string
  topic: string | null
  owner: string
  ownerId: string
  urgency: string
  /** ISO instant. */
  receivedAt: string
  /** Belgian business days since received. */
  waitingDays: number
  /** Whole hours since effectiveStart(received); only meaningful when waitingDays === 0. */
  waitingHours: number
}

export interface NotStartedSection {
  count: number
  /** Oldest first. */
  tickets: NotStartedTicket[]
}

export interface WorkloadRow {
  id: string
  name: string
  open: number
  highLoad: boolean
  /** Why the engineer can't take tickets today ("On leave until 3 Jan 2027"), or null when available. */
  away: string | null
  /** Leave or project work starting within the next days ("On leave from 24 Dec 2026"), or null. Not set while away. */
  awaySoon: string | null
  byStatus: Record<OpenStatus, number>
  ticketIds: string[]
}

/** Who has room: available engineers fewest open first, then those away; `highLoad` = open above `highLoadAbove` (team average × 1.5). */
export interface WorkloadSection {
  /** Open desc, then name. */
  rows: WorkloadRow[]
  /** Mean of `open` over the rows, one decimal. */
  teamAverage: number
  /** Team average × 1.5, one decimal: a row above it is on high load. */
  highLoadAbove: number
}

/** Fields every ticket row of the new sections shares. */
export interface TicketRef {
  id: string
  ticketNumber: string
  partner: string
  topic: string | null
  owner: string
}

export interface AgingTicket extends TicketRef {
  status: string
  /** Business days since first received. */
  ageDays: number
}

export interface AgingBucket {
  key: 'low' | 'mid' | 'high'
  label: string
  count: number
  ticketIds: string[]
}

export interface AgingSection {
  /** Always three buckets: low, mid, high. */
  buckets: AgingBucket[]
  /** Team-controlled tickets aged exactly agingEdgeHigh today: they become late on the next business day. */
  dueTomorrow: { count: number; ticketIds: string[] }
  /** Team-controlled tickets per business day of age, 0 … 6 (6 = 6 or more), split by status (in progress includes
   *  reopened). Drives the Today "promise line" ruler. */
  byDay: Array<{ day: number; notStarted: string[]; inProgress: string[] }>
  /** Team-controlled open tickets counted. */
  total: number
  /** Tickets of the oldest bucket, oldest first. */
  oldest: AgingTicket[]
  /** Label of the oldest bucket. */
  oldestLabel: string
}

export interface UrgentTicket extends TicketRef {
  /** ISO instant. */
  receivedAt: string
  waitingDays: number
  waitingHours: number
  /** True when it should already have been picked up by the end of the day it arrived. */
  overdue: boolean
}

export interface UrgentSection {
  count: number
  overdueCount: number
  /** Oldest first. */
  tickets: UrgentTicket[]
}

export interface ReminderTicket extends TicketRef {
  /** ISO instant the ticket went on hold. */
  onHoldSince: string
  /** ISO instant or null. */
  lastReminderAt: string | null
  /** Business days since the reminder clock started. */
  waitingDays: number
}

export interface RemindersSection {
  count: number
  /** Longest waiting first. */
  tickets: ReminderTicket[]
}

export interface ReturnedTicket extends TicketRef {
  /** ISO instant the ticket came back from L2. */
  returnedAt: string
  status: string
  daysSince: number
  /** daysSince > l2ReturnedUnansweredDays. */
  flagged: boolean
}

export interface ReturnedSection {
  count: number
  /** Longest first. */
  tickets: ReturnedTicket[]
}

export interface ClosingTicket extends TicketRef {
  status: string
  /** ISO instant of solvedAt (else actualEnd). */
  solvedAt: string
}

export interface ClosingSection {
  count: number
  tickets: ClosingTicket[]
}

export interface DailyOpsSettings {
  agingEdgeLow: number
  agingEdgeHigh: number
  reminderAfterDays: number
  reopenWindowDays: number
  l2ReturnedUnansweredDays: number
}

/** On-hold tickets grouped by reason: non-zero reasons only, biggest first ('NOT_SET' when no reason was given). */
export interface OnHoldByReason {
  count: number
  byReason: Array<{
    reason: string; count: number; ticketIds: string[]; longestDays: number
    /** The tickets, oldest received first (for rows that list them). */
    tickets: Array<{ id: string; ticketNumber: string; partner: string; topic: string | null; receivedAt: string; ageDays: number; waitingHours: number }>
  }>
}

export interface DailyOpsData {
  onHold: OnHoldByReason
  /** The merged action queue (each ticket once). */
  queue: QueueSection
  /** ISO instant. */
  generatedAt: string
  settings: DailyOpsSettings
  notStarted: NotStartedSection
  workload: WorkloadSection
  aging: AgingSection
  urgent: UrgentSection
  reminders: RemindersSection
  returned: ReturnedSection
  closing: ClosingSection
}

// ─── The action queue: every ticket needing action today, once, with all its reasons ───────────────────────

/** Why a ticket is in the queue. Order of severity is given by QUEUE_RANK, not by this list. */
export type QueueReason = 'urgent' | 'returned' | 'old' | 'reminder' | 'notStarted'
export const QUEUE_REASONS: readonly QueueReason[] = ['urgent', 'returned', 'old', 'reminder', 'notStarted']

export interface QueueTicket extends TicketRef {
  ownerId: string
  status: string
  /** ISO instant the ticket was received. */
  receivedAt: string
  /** Belgian business days since received (same basis as the aging buckets). */
  ageDays: number
  /** Whole hours since the effective start; shown when ageDays === 0. */
  waitingHours: number
  /** The row's reasons, most severe first. */
  reasons: QueueReason[]
  /** Best (lowest) severity rank of the row: 0 urgent overdue · 1 urgent today · 2 back from L2 answer due · 3 old ·
   *  4 reminder due · 5 back from L2 · 6 not started. */
  rank: number
  /** Only meaningful with 'urgent': the day it arrived has ended. */
  urgentOverdue: boolean
  reminder: { waitingDays: number; lastReminderAt: string | null } | null
  returned: { daysSince: number; flagged: boolean } | null
}

export interface QueueSection {
  /** Sorted: rank, then oldest received, then ticket number. */
  tickets: QueueTicket[]
  /** Tickets carrying each reason (a ticket can count under several). */
  counts: Record<QueueReason, number>
}
