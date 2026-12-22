import { BAND_HIGH_MIN, BAND_LOW_BELOW, BAND_MIN_CONFIDENCE } from './evidence'

export const K = 5
export const HALF_LIFE_DAYS = 90
export const TEAM_FALLBACK = 0.75
export const TEAM_MIN_VERDICTS = 10

const DAY_MS = 86_400_000
const TEAM_WINDOW_DAYS = 365

export const VERDICT_VALUE: Record<'VALID' | 'PARTLY_VALID' | 'NOT_VALID', number> = {
  VALID: 1,
  PARTLY_VALID: 0.5,
  NOT_VALID: 0,
}

export interface ScoredRequest {
  requestId: string
  engineerId: string
  requestedAt: Date
  selfApproved: boolean
  state: string
  contestedAt: Date | null
  entries: Array<{ verdict: string; source: string; weight: number; createdAt: Date }>
}

/** Latest entry; null when withdrawn, self-approved, no entries, VALID_WRONG_ROUTE, or a contest is open. */
export function effectiveVerdict(r: ScoredRequest): { value: number; weight: number } | null {
  if (r.state === 'WITHDRAWN' || r.selfApproved || r.entries.length === 0) return null
  const latest = r.entries.reduce((a, b) => (b.createdAt.getTime() >= a.createdAt.getTime() ? b : a))
  // A contest is open when it was raised after the latest entry (a CONTEST entry would be the latest otherwise).
  if (r.contestedAt && r.contestedAt.getTime() > latest.createdAt.getTime()) return null
  if (!(latest.verdict in VERDICT_VALUE)) return null
  return { value: VERDICT_VALUE[latest.verdict as keyof typeof VERDICT_VALUE], weight: latest.weight }
}

export function decayedWeight(weight: number, requestedAt: Date, now: Date): number {
  const days = Math.max(0, (now.getTime() - requestedAt.getTime()) / DAY_MS)
  return weight * Math.pow(0.5, days / HALF_LIFE_DAYS)
}

export function teamRate(all: ScoredRequest[], now: Date): number {
  const cutoff = now.getTime() - TEAM_WINDOW_DAYS * DAY_MS
  let counted = 0
  let num = 0
  let den = 0
  for (const r of all) {
    if (r.requestedAt.getTime() < cutoff) continue
    const v = effectiveVerdict(r)
    if (!v) continue
    counted++
    const w = decayedWeight(v.weight, r.requestedAt, now)
    num += w * v.value
    den += w
  }
  if (counted < TEAM_MIN_VERDICTS || den === 0) return TEAM_FALLBACK
  return num / den
}

export type Band = 'high' | 'normal' | 'low' | 'notEnough'

export interface Credibility {
  score: number
  confidence: number
  band: Band
  counted: number
}

export function credibilityOf(mine: ScoredRequest[], team: number, now: Date): Credibility {
  let counted = 0
  let sumW = 0
  let sumWV = 0
  for (const r of mine) {
    const v = effectiveVerdict(r)
    if (!v) continue
    counted++
    const w = decayedWeight(v.weight, r.requestedAt, now)
    sumW += w
    sumWV += w * v.value
  }
  const score = (sumWV + K * team) / (sumW + K)
  const confidence = sumW / (sumW + K)
  const band: Band = confidence < BAND_MIN_CONFIDENCE ? 'notEnough'
    : score >= BAND_HIGH_MIN ? 'high' : score < BAND_LOW_BELOW ? 'low' : 'normal'
  return { score, confidence, band, counted }
}
