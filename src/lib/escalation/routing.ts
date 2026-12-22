import type { EscalationVerdict, EscalationRoute, EscalationRequestState } from '@prisma/client'
import { businessDaysBetween } from '@/lib/be-calendar'
import { businessHoursBetween } from '@/lib/business-hours'
import type { Band } from './credibility'
import { ROUTE_FAST_LANE_MIN, ROUTE_REVIEW_MIN } from './evidence'

export type Action = 'APPROVE' | 'ASSIGN' | 'SOLVE' | 'SEND_BACK'

export const ALLOWED_VERDICTS: Record<Action, readonly EscalationVerdict[]> = {
  APPROVE: ['VALID', 'PARTLY_VALID'],
  ASSIGN: ['VALID_WRONG_ROUTE', 'PARTLY_VALID', 'NOT_VALID'],
  SOLVE: ['VALID', 'VALID_WRONG_ROUTE', 'PARTLY_VALID', 'NOT_VALID'],
  SEND_BACK: ['PARTLY_VALID', 'NOT_VALID'],
}

export const ACTION_STATE: Record<Action, EscalationRequestState> = {
  APPROVE: 'APPROVED',
  ASSIGN: 'ASSIGNED',
  SOLVE: 'SOLVED_BY_REVIEWER',
  SEND_BACK: 'SENT_BACK',
}

export function routeFor(evidence: number, band: Band, urgent: boolean): EscalationRoute {
  const b = band === 'notEnough' ? 'normal' : band
  let route: EscalationRoute
  if (b === 'high') route = evidence >= ROUTE_REVIEW_MIN ? 'FAST_LANE' : 'REVIEW'
  else if (b === 'normal') route = evidence >= ROUTE_FAST_LANE_MIN ? 'FAST_LANE' : evidence >= ROUTE_REVIEW_MIN ? 'REVIEW' : 'REWORK'
  else route = evidence >= ROUTE_REVIEW_MIN ? 'REVIEW' : 'REWORK'
  return urgent && route === 'REWORK' ? 'REVIEW' : route
}

export function isOverdue(createdAt: Date, now: Date, overdueHours: number, startHour: number, endHour: number): boolean {
  return businessHoursBetween(createdAt, now, startHour, endHour) > overdueHours
}

export function isLate(l1Since: Date, requestedAt: Date, lateDays: number): boolean {
  return businessDaysBetween(l1Since, requestedAt) > lateDays
}

export function canContest(decidedAt: Date, now: Date, contestDays: number, alreadyContested: boolean): boolean {
  return !alreadyContested && businessDaysBetween(decidedAt, now) <= contestDays
}
