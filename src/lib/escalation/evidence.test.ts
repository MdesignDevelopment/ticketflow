import { describe, it, expect } from 'vitest'
import {
  BAND_HIGH_MIN, BAND_LOW_BELOW, BAND_MIN_CONFIDENCE, ENGINE_VERSION, EVIDENCE_POINTS, OTHER_CAP, ROUTE_FAST_LANE_MIN, ROUTE_REVIEW_MIN,
  evidenceErrors, evidenceScore, type Evidence, type EvidenceFacts,
} from './evidence'

const base: EvidenceFacts = {
  reason: 'NEEDS_L2_RIGHTS',
  evidenceComplete: true,
  l1Hours: 0.4,
  minL1Hours: 2,
  urgent: false,
  topicL1Rates: [{ topic: 'Partner role sync', rate: 0.82 }],
  topicL1Percent: 60,
  solutionExistsForTopic: true,
  helpAsked: false,
}

describe('engine constants (ENGINE_VERSION 1)', () => {
  it('are the version 1 values', () => {
    expect(ENGINE_VERSION).toBe(1)
    expect(EVIDENCE_POINTS).toEqual({ complete: 35, l1Time: 20, uncommonAtL1: 20, noSolution: 10, helpAsked: 15 })
    expect(OTHER_CAP).toBe(60)
    expect([BAND_LOW_BELOW, BAND_HIGH_MIN, BAND_MIN_CONFIDENCE]).toEqual([0.5, 0.75, 0.5])
    expect([ROUTE_REVIEW_MIN, ROUTE_FAST_LANE_MIN]).toEqual([40, 70])
  })
})

describe('evidenceScore', () => {
  it('Sam example scores the complete-evidence points', () => {
    expect(evidenceScore(base)).toEqual({ score: EVIDENCE_POINTS.complete, parts: ['complete'] })
  })
  it('strong case adds L1 time and help', () => {
    expect(evidenceScore({ ...base, l1Hours: 3, helpAsked: true }).score)
      .toBe(EVIDENCE_POINTS.complete + EVIDENCE_POINTS.l1Time + EVIDENCE_POINTS.helpAsked)
  })
  it('no topics gives neither topic bonus', () => {
    const r = evidenceScore({ ...base, topicL1Rates: [], solutionExistsForTopic: false })
    expect(r.parts).toEqual(['complete'])
  })
  it('two topics need every one to be uncommon', () => {
    const t = (rates: Array<number | null>) =>
      evidenceScore({ ...base, solutionExistsForTopic: true, topicL1Rates: rates.map((rate, i) => ({ topic: `t${i}`, rate })) })
    expect(t([0.3, 0.7]).parts).not.toContain('uncommonAtL1')
    expect(t([0.3, null]).parts).toContain('uncommonAtL1')
  })
  it('caps OTHER at 60', () => {
    const r = evidenceScore({
      ...base, reason: 'OTHER', l1Hours: 3, helpAsked: true, solutionExistsForTopic: false,
      topicL1Rates: [{ topic: 'x', rate: null }],
    })
    expect(r.score).toBe(OTHER_CAP)
    expect(r.parts).toContain('otherCap')
    expect(r.parts[r.parts.length - 1]).toBe('otherCap')
  })
  it('urgent earns the l1Time points', () => {
    expect(evidenceScore({ ...base, urgent: true, l1Hours: 0 }).parts).toContain('l1Time')
  })
})

describe('evidenceErrors', () => {
  const ok: Evidence = { tried: 'Checked the role mapping.' }
  it('OTHER needs 120 characters', () => {
    expect(evidenceErrors('OTHER', { ...ok, justification: 'a'.repeat(119) })).toHaveProperty('justification')
    expect(evidenceErrors('OTHER', { ...ok, justification: 'a'.repeat(120) })).toEqual({})
  })
  it('SYSTEM_BUG needs steps', () => {
    const e = evidenceErrors('SYSTEM_BUG', { ...ok, expectedActual: 'x' })
    expect(Object.keys(e)).toEqual(['steps'])
  })
  it('blank tried errors', () => {
    expect(evidenceErrors('NEEDS_L2_RIGHTS', { tried: '  ', missingPermission: 'x' })).toHaveProperty('tried')
  })
  it('tooling and marlin fields', () => {
    expect(Object.keys(evidenceErrors('NEEDS_L2_TOOLING', ok)).sort()).toEqual(['tool', 'toolNeed'])
    expect(Object.keys(evidenceErrors('MARLIN_DATA_ISSUE', ok))).toEqual(['recordId'])
  })
})
