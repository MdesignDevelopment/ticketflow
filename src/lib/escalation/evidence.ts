import type { EscalationReason } from '@/lib/escalation-reasons'

/** Bump when the point values or rules below change. */
export const ENGINE_VERSION = 1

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

const OTHER_CAP = 60

export function evidenceScore(f: EvidenceFacts): { score: number; parts: EvidencePart[] } {
  let score = 0
  const parts: EvidencePart[] = []
  const add = (p: EvidencePart, pts: number) => {
    score += pts
    parts.push(p)
  }
  const hasTopics = f.topicL1Rates.length > 0
  if (f.evidenceComplete) add('complete', 35)
  if (f.l1Hours >= f.minL1Hours || f.urgent) add('l1Time', 20)
  if (hasTopics && f.topicL1Rates.every(t => t.rate === null || t.rate * 100 < f.topicL1Percent)) add('uncommonAtL1', 20)
  if (hasTopics && !f.solutionExistsForTopic) add('noSolution', 10)
  if (f.helpAsked) add('helpAsked', 15)
  if (f.reason === 'OTHER' && score > OTHER_CAP) {
    score = OTHER_CAP
    parts.push('otherCap')
  }
  return { score, parts }
}
