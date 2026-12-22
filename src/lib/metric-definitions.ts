// One place for the exact definition of every dashboard figure. Pure (no prisma): safe for client components.
// Threshold values always come from the settings, never from literals.

import type { DashboardSettings } from './dashboard-settings'

export type MetricId =
  | 'completionRate'
  | 'resolutionTime'
  | 'firstReplyTime'
  | 'escalationRate'
  | 'reopenRate'
  | 'firstTimeFix'
  | 'openAtL2'
  | 'week'
  | 'backlog'
  | 'received'
  | 'solved'
  | 'completionSplit'
  | 'notStarted'
  | 'urgentNotPickedUp'
  | 'aging'
  | 'oldTickets'
  | 'workload'
  | 'remindersDue'
  | 'returnedFromL2'
  | 'closingToday'
  | 'l2Escalated'
  | 'l2Returned'
  | 'l2Age'
  | 'l2AvgReturned'
  | 'l2AvgDays'
  | 'l2ByReason'
  | 'l2ByTopic'
  | 'lateTomorrow'
  | 'missingJira'
  | 'onHoldByReason'

export const METRIC_IDS: readonly MetricId[] = [
  'completionRate', 'resolutionTime', 'firstReplyTime', 'escalationRate', 'reopenRate', 'firstTimeFix', 'openAtL2',
  'week', 'backlog', 'received', 'solved', 'completionSplit', 'notStarted', 'urgentNotPickedUp', 'aging', 'oldTickets',
  'workload', 'remindersDue', 'returnedFromL2', 'closingToday', 'l2Escalated', 'l2Returned', 'l2Age', 'l2AvgReturned',
  'l2AvgDays', 'l2ByReason', 'l2ByTopic', 'lateTomorrow', 'missingJira', 'onHoldByReason',
]

/** The day the status history started; older tickets have no recorded waiting or escalation dates. */
const HISTORY_START = '15 Jun 2026'
/** Share of the team average above which an engineer is flagged "High load" (see DailyOpsTab). */
const HIGH_LOAD_PERCENT = 150

const days = (n: number) => `${n} business day${n === 1 ? '' : 's'}`

export function metricDefinition(id: MetricId, s: DashboardSettings): { title: string; text: string } {
  switch (id) {
    case 'completionRate':
      return {
        title: 'Completion rate',
        text: 'Tickets solved in the period ÷ tickets received in the period. Can be above 100% when older tickets are solved.',
      }
    case 'resolutionTime':
      return {
        title: 'Resolution time',
        text: `Business days from received to solved, excluding time on hold and at L2. Belgian public holidays and weekends don't count. Tickets received before the history log started (${HISTORY_START}) are left out because their waiting time isn't recorded.`,
      }
    case 'firstReplyTime':
      return {
        title: 'First reply time',
        text: 'Business days from received to the first reply to the partner (the confirmation email being copied).',
      }
    case 'escalationRate':
      return { title: 'Escalation rate', text: 'Tickets escalated to L2 ÷ tickets received.' }
    case 'reopenRate':
      return {
        title: 'Reopen rate',
        text: `Tickets reopened within the reopen window (${days(s.reopenWindowDays)}) ÷ tickets solved.`,
      }
    case 'firstTimeFix':
      return { title: 'First-time fix', text: 'Solved without reopening and without escalation ÷ tickets solved.' }
    case 'openAtL2':
      return { title: 'Open at L2', text: 'All escalations not yet returned by L2, whatever their date.' }
    case 'week':
      return {
        title: 'Week',
        text: 'Monday to Friday, cut-off Friday end of day (Brussels). Tickets received at the weekend count from Monday.',
      }
    case 'backlog':
      return {
        title: 'Backlog',
        text: 'Open tickets (not started, in progress, on hold, at L2, reopened) at the cut-off, rebuilt from the status history.',
      }
    case 'received':
      return {
        title: 'Received',
        text: 'Tickets that arrived in the period, by the date they were received. Tickets received at the weekend count from Monday.',
      }
    case 'solved':
      return { title: 'Solved', text: 'Tickets marked solved in the period, whatever date they were received.' }
    case 'completionSplit':
      return {
        title: 'Completion split',
        text: 'The tickets received in the period, by their status at the end of the period: solved, at L2, on hold, not started, or in progress (reopened included). The five add up to the tickets received.',
      }
    case 'notStarted':
      return { title: 'Not started', text: 'Open tickets still in the "Not yet started" status, oldest first.' }
    case 'urgentNotPickedUp':
      return {
        title: 'Urgent tickets not picked up',
        text: 'Urgency High, not started; red once the day it arrived has ended.',
      }
    case 'aging':
      return {
        title: 'Ticket aging',
        text: `Open tickets the team is working on (not started, in progress, reopened; on hold and at L2 don't count), by business days since received: up to ${days(s.agingEdgeLow)}, ${s.agingEdgeLow + 1} to ${days(s.agingEdgeHigh)}, and more than ${days(s.agingEdgeHigh)}.`,
      }
    case 'lateTomorrow':
      return {
        title: 'Late tomorrow',
        text: `Tickets the team is working on that are exactly ${days(s.agingEdgeHigh)} old today: if nobody moves them, they pass the promise on the next business day.`,
      }
    case 'missingJira':
      return {
        title: 'At L2 without a Jira link',
        text: 'Tickets escalated to L2 whose description has no Jira (atlassian.net) link, so L2 cannot follow them up.',
      }
    case 'onHoldByReason':
      return {
        title: 'On hold, by reason',
        text: 'Tickets on hold, grouped by the reason set on the ticket ("Reason not set" when none was chosen), with the longest wait in business days.',
      }
    case 'oldTickets':
      return {
        title: 'Old tickets',
        text: `Open tickets the team is working on that were received more than ${days(s.agingEdgeHigh)} ago.`,
      }
    case 'workload':
      return {
        title: 'Workload',
        text: `Not started + in progress + on hold + reopened; tickets at L2 don't count. High load above ${HIGH_LOAD_PERCENT}% of the team average.`,
      }
    case 'remindersDue':
      return {
        title: 'Reminders due',
        text: `Tickets on hold waiting for the partner, with no reminder for ${days(s.reminderAfterDays)} or more, counted from when they went on hold or from the last reminder.`,
      }
    case 'returnedFromL2':
      return {
        title: 'Back from L2',
        text: `Open tickets whose latest status change was the return from L2. Flagged "Answer due" when more than ${days(s.l2ReturnedUnansweredDays)} have passed since.`,
      }
    case 'closingToday':
      return {
        title: 'Closing today',
        text: `Solved tickets whose reopen window (${days(s.reopenWindowDays)}) ends today; after tonight they are closed for good.`,
      }
    case 'l2Escalated':
      return {
        title: 'Escalated to L2',
        text: 'Tickets that went to L2 in the week, counted once even if escalated again. Tickets created directly at L2 count in the week they were received.',
      }
    case 'l2Returned':
      return { title: 'Returned from L2', text: 'Tickets that left L2 in the week, counted once even if returned again.' }
    case 'l2Age':
      return {
        title: 'Age of open escalations',
        text: `Business days since the latest escalation of tickets now at L2: under ${days(s.l2AgeEdgeShort)}, ${s.l2AgeEdgeShort} to ${days(s.l2AgeEdgeLong)}, and over ${days(s.l2AgeEdgeLong)}. Tickets escalated before ${HISTORY_START} have no recorded date; their age is shown as at least the days since then.`,
      }
    case 'l2AvgReturned':
      return {
        title: 'Average time at L2 (returned)',
        text: `Average business days at L2 of tickets that left L2 in the selected period, measured from their latest escalation before the return. Tickets escalated before ${HISTORY_START} have no recorded date and are left out.`,
      }
    case 'l2AvgDays':
      return {
        title: 'Average time at L2 (open)',
        text: `Average business days at L2 of the tickets at L2 now, since their latest escalation. Tickets escalated before ${HISTORY_START} have no recorded date and are left out.`,
      }
    case 'l2ByReason':
      return { title: 'Open by escalation reason', text: 'Tickets at L2 now, grouped by the reason given when they were escalated.' }
    case 'l2ByTopic':
      return {
        title: 'Open by topic',
        text: 'Tickets at L2 now, grouped by topic; each topic of a multi-topic ticket counts. The eight largest topics are shown, the rest under Other.',
      }
  }
}
