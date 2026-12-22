/**
 * Contract between the "Today" data loader (getTodayData.ts, server) and its view (TodayView.tsx).
 * Everything here is serialisable: dates are ISO strings, ages are whole business days (Mon–Fri).
 */
import type { OnHoldReason } from '@/lib/on-hold-reasons'

/** 'team': every ticket. 'mine': only tickets owned by `engineerId` (workload stays team-wide). */
export type TodayScope = 'team' | 'mine'

/** A ticket reference as shown in every table of the view. */
export interface TicketRef {
  id: string
  ticketNumber: string
  partner: string
  /** issueTopic, or null when not set yet. */
  topic: string | null
  /** Owner engineer's display name. */
  owner: string
  /** Owner engineer's user id (for export filters). */
  ownerId: string
  /** Ticket startDate (ISO), for the export time frame. */
  startDate: string
}

export type AlertTone = 'danger' | 'warning'

/** A banner at the top: only alerts that currently fire are sent. Ordered danger first. */
export interface TodayAlert {
  id: 'urgent-not-picked-up' | 'l2-backlog-growing' | 'not-started-since-yesterday'
  tone: AlertTone
  title: string
  /** One line of detail, e.g. "#31902 · ZTE · received 08:40" or "35 escalated, 6 returned in the last 4 weeks". */
  detail: string
  /** Tickets the alert is about (the view links the first few), may be empty. */
  tickets: TicketRef[]
}

export interface TodayKpis {
  notStarted: number
  onHold: number
  /** Open ESCALATED_TO_L2 tickets. */
  l2Open: number
  /** l2.flow.escalated − l2.flow.returned (can be negative). */
  l2NetGrowth: number
  /** Active (NOT_YET_STARTED / IN_PROGRESS) tickets older than RULES.oldTicketDays. */
  olderThan: number
  urgentWaiting: number
  remindersDue: number
  backFromL2: number
}

export interface AgeBucket {
  /** e.g. "0–1 day", "1–3 days", "3+ days"; for L2: "0–5 days", "6–20 days", "21–60 days", "61+ days". */
  label: string
  count: number
}

export interface OldTicket extends TicketRef {
  status: string
  ageDays: number
}

export type LoadLevel = 'available' | 'normal' | 'high'

export interface EngineerLoad {
  id: string
  name: string
  /** Tickets in the engineer's hands: NOT_YET_STARTED, IN_PROGRESS, ON_HOLD (not those parked with L2). */
  open: number
  level: LoadLevel
}

export type WaitingReason = 'L2' | 'ON_HOLD'

export interface WaitingTicket extends TicketRef {
  reason: WaitingReason
  /** First line of the description, trimmed to ~120 chars; the on-hold justification. Null for none. */
  note: string | null
  /** When it entered ON_HOLD / ESCALATED_TO_L2 (ISO). For L2 without history: startDate. */
  since: string
  waitingDays: number
  /** Short imperative, e.g. "Follow up the L2 fix", "Send reminder today", "Check again Wed 16 Dec". */
  nextAction: string
  reminderDue: boolean
  /** First atlassian.net URL found in the description, or null. */
  jiraUrl: string | null
  /** ON_HOLD only: the stored reason, or null when not set (tickets put on hold before reasons existed). Always null for L2. */
  holdReason: OnHoldReason | null
  /** ON_HOLD only: when a reminder was last sent (ISO), or null. */
  lastReminderAt: string | null
}

export interface OnHoldSummary {
  count: number
  /** Every reason in ON_HOLD_REASONS order (count may be 0), then 'NOT_SET' last only when > 0. */
  byReason: { reason: OnHoldReason | 'NOT_SET'; count: number }[]
  remindersDue: number
  /** Longest on-hold wait, in business days (0 when none). */
  longestDays: number
}

export interface L2WeekFlow {
  /** Monday of the week, "7 Dec" (Brussels). */
  weekLabel: string
  escalated: number
  returned: number
}

export interface L2Overview {
  /** Open ESCALATED_TO_L2 tickets. */
  open: number
  /** Business days since escalation, four buckets in order (labels in AgeBucket doc). */
  ageBuckets: AgeBucket[]
  /** Top RULES.l2TopTopics topics by open L2 count, descending; null topic → "No topic"; the rest folded into "Other" (last, only if > 0). */
  byTopic: { topic: string; count: number }[]
  /** Status changes into / out of ESCALATED_TO_L2 over the last RULES.l2FlowWeeks weeks. */
  flow: { weeks: number; escalated: number; returned: number }
  /** The same flow per calendar week (Mon–Sun), last 8 weeks, oldest first; the current week is partial. */
  weekly: L2WeekFlow[]
  /** Open L2 tickets, reason 'L2', longest-waiting first. */
  tickets: WaitingTicket[]
  /** Open L2 tickets whose description has no atlassian.net link. */
  missingJira: number
}

export interface ReminderRow extends TicketRef {
  /** Business days since the reminder clock started: max(since, lastReminderAt). */
  waitingDays: number
  lastReminderAt: string | null
}
export interface BackFromL2Row extends TicketRef {
  /** When it left ESCALATED_TO_L2 (ISO). */
  returnedAt: string
  status: string
}
export interface ClosingRow extends TicketRef {
  /** actualEnd (ISO). */
  solvedAt: string
}

export interface TodayData {
  /** Server time the data was read (ISO). */
  generatedAt: string
  scope: TodayScope
  /** The signed-in user's id (used for 'mine' links and to mark their workload row). */
  viewerId: string
  /** Open tickets (NOT_YET_STARTED, IN_PROGRESS, ON_HOLD, ESCALATED_TO_L2) for each scope, whatever the active scope: shown on the Team / Mine switch. */
  scopeCounts: { team: number; mine: number }
  alerts: TodayAlert[]
  kpis: TodayKpis
  ageBuckets: AgeBucket[]
  /** Active tickets in the oldest bucket, oldest first. */
  oldTickets: OldTicket[]
  /** Active engineers, highest load first. Always team-wide, whatever the scope. */
  workload: EngineerLoad[]
  /** Names of the lowest-load engineers (ties included), for the suggestion line. */
  suggestedEngineers: string[]
  onHoldSummary: OnHoldSummary
  /** ON_HOLD tickets only (reason 'ON_HOLD'), longest-waiting first. */
  onHold: WaitingTicket[]
  l2: L2Overview
  reminders: ReminderRow[]
  backFromL2: BackFromL2Row[]
  closingToday: ClosingRow[]
}
