// Pure rules for the dashboard timestamp backfill (receivedAt / assignedAt / solvedAt).
import { brusselsYmd } from './time-frames'
import { brusselsStartOfDay } from './be-calendar'

export type Rule =
  | 'created-same-day'
  | 'start-date-midnight'
  | 'engineer-history'
  | 'engineer-history-mismatch'
  | 'assigned-at-creation'
  | 'status-history'
  | 'not-recorded'
  | 'already-set'
  | 'not-applicable'

export interface RuleResult { value: Date | null; rule: Rule }
export interface HistoryRow { newValue: string | null; createdAt: Date }

export const isCreatedSameDay = (t: { createdAt: Date; startDate: Date }): boolean =>
  brusselsYmd(t.createdAt) === brusselsYmd(t.startDate)

export function ruleReceivedAt(t: { createdAt: Date; startDate: Date; receivedAt: Date | null }): RuleResult {
  if (t.receivedAt) return { value: t.receivedAt, rule: 'already-set' }
  if (isCreatedSameDay(t)) return { value: t.createdAt, rule: 'created-same-day' }
  return { value: brusselsStartOfDay(brusselsYmd(t.startDate)), rule: 'start-date-midnight' }
}

export function ruleAssignedAt(
  t: { createdAt: Date; startDate: Date; engineerId: string | null; assignedAt: Date | null },
  engineerRows: HistoryRow[],
): RuleResult {
  if (t.assignedAt) return { value: t.assignedAt, rule: 'already-set' }
  if (engineerRows.length > 0) {
    const match = engineerRows
      .filter(r => r.newValue === t.engineerId)
      .reduce<Date | null>((best, r) => (!best || r.createdAt > best ? r.createdAt : best), null)
    return match ? { value: match, rule: 'engineer-history' } : { value: null, rule: 'engineer-history-mismatch' }
  }
  if (isCreatedSameDay(t)) return { value: t.createdAt, rule: 'assigned-at-creation' }
  return { value: null, rule: 'not-recorded' }
}

export function ruleSolvedAt(
  t: { status: string; solvedAt: Date | null },
  statusRows: HistoryRow[],
): RuleResult {
  if (t.solvedAt) return { value: t.solvedAt, rule: 'already-set' }
  if (t.status !== 'DONE' && t.status !== 'DONE_BY_L2') return { value: null, rule: 'not-applicable' }
  const latest = statusRows
    .filter(r => r.newValue === 'DONE' || r.newValue === 'DONE_BY_L2')
    .reduce<Date | null>((best, r) => (!best || r.createdAt > best ? r.createdAt : best), null)
  return latest ? { value: latest, rule: 'status-history' } : { value: null, rule: 'not-recorded' }
}
