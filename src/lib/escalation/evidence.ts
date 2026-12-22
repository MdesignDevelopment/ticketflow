import type { EscalationReason } from '@/lib/escalation-reasons'

/** Bump when the point values or rules below change. */
export const ENGINE_VERSION = 1

/** Evidence points per part (they add up to 100). */
export const EVIDENCE_POINTS = { complete: 35, l1Time: 20, uncommonAtL1: 20, noSolution: 10, helpAsked: 15 } as const
/** The most a request with reason Other can score. */
export const OTHER_CAP = 60
/** Credibility bands: low below BAND_LOW_BELOW, high from BAND_HIGH_MIN; below BAND_MIN_CONFIDENCE it is "not enough data". */
export const BAND_LOW_BELOW = 0.5
export const BAND_HIGH_MIN = 0.75
export const BAND_MIN_CONFIDENCE = 0.5
/** Routing: evidence from ROUTE_REVIEW_MIN goes to review, from ROUTE_FAST_LANE_MIN to the fast lane (normal band). */
export const ROUTE_REVIEW_MIN = 40
export const ROUTE_FAST_LANE_MIN = 70

export type Evidence = {
  tried: string
  missingPermission?: string // NEEDS_L2_RIGHTS
  tool?: string // NEEDS_L2_TOOLING
  toolNeed?: string
  steps?: string // SYSTEM_BUG
  expectedActual?: string
  recordId?: string // MARLIN_DATA_ISSUE
  justification?: string // OTHER, at least 120 characters trimmed
  solutionLookedAt?: string | null
}

export const JUSTIFICATION_MIN_LENGTH = 120

const REQUIRED: Record<EscalationReason, Array<keyof Evidence>> = {
  NEEDS_L2_RIGHTS: ['missingPermission'],
  NEEDS_L2_TOOLING: ['tool', 'toolNeed'],
  SYSTEM_BUG: ['steps', 'expectedActual'],
  MARLIN_DATA_ISSUE: ['recordId'],
  OTHER: ['justification'],
}

const MESSAGE: Partial<Record<keyof Evidence, string>> = {
  tried: 'Say what you already tried.',
  missingPermission: 'Name the permission you are missing.',
  tool: 'Name the tool.',
  toolNeed: 'Say what you need the tool for.',
  steps: 'List the steps to reproduce it.',
  expectedActual: 'Say what you expected and what happened.',
  recordId: 'Enter the record ID.',
}

export function evidenceErrors(reason: EscalationReason, e: Evidence): Partial<Record<keyof Evidence, string>> {
  const errors: Partial<Record<keyof Evidence, string>> = {}
  const blank = (k: keyof Evidence) => {
    const v = e[k]
    return typeof v !== 'string' || v.trim() === ''
  }
  for (const k of ['tried', ...REQUIRED[reason]] as Array<keyof Evidence>) {
    if (k === 'justification') {
      const len = (e.justification ?? '').trim().length
      if (len < JUSTIFICATION_MIN_LENGTH) errors.justification = `Write at least ${JUSTIFICATION_MIN_LENGTH} characters.`
    } else if (blank(k)) {
      errors[k] = MESSAGE[k] ?? 'This field is required.'
    }
  }
  return errors
}

export interface EvidenceFacts {
  reason: EscalationReason
  evidenceComplete: boolean
  l1Hours: number
  minL1Hours: number
  urgent: boolean
  topicL1Rates: Array<{ topic: string; rate: number | null }> // null = no closed tickets in 90 days
  topicL1Percent: number
  solutionExistsForTopic: boolean
  helpAsked: boolean
}

export type EvidencePart = 'complete' | 'l1Time' | 'uncommonAtL1' | 'noSolution' | 'helpAsked' | 'otherCap'

export function evidenceScore(f: EvidenceFacts): { score: number; parts: EvidencePart[] } {
  let score = 0
  const parts: EvidencePart[] = []
  const add = (p: EvidencePart, pts: number) => {
    score += pts
    parts.push(p)
  }
  const hasTopics = f.topicL1Rates.length > 0
  if (f.evidenceComplete) add('complete', EVIDENCE_POINTS.complete)
  if (f.l1Hours >= f.minL1Hours || f.urgent) add('l1Time', EVIDENCE_POINTS.l1Time)
  if (hasTopics && f.topicL1Rates.every(t => t.rate === null || t.rate * 100 < f.topicL1Percent)) add('uncommonAtL1', EVIDENCE_POINTS.uncommonAtL1)
  if (hasTopics && !f.solutionExistsForTopic) add('noSolution', EVIDENCE_POINTS.noSolution)
  if (f.helpAsked) add('helpAsked', EVIDENCE_POINTS.helpAsked)
  if (f.reason === 'OTHER' && score > OTHER_CAP) {
    score = OTHER_CAP
    parts.push('otherCap')
  }
  return { score, parts }
}
