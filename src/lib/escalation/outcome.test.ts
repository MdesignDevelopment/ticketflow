import { describe, it, expect } from 'vitest'
import { outcomeAction } from './outcome'

const base = { from: 'IN_PROGRESS', to: 'IN_PROGRESS', archiving: false, wasAtL2Since: false }
const req = (state: string, o: Partial<{ sampled: boolean; selfApproved: boolean; hasReviewerEntry: boolean; hasOutcomeEntry: boolean }> = {}) =>
  ({ state, sampled: false, selfApproved: false, hasReviewerEntry: false, hasOutcomeEntry: false, ...o })

describe('outcomeAction', () => {
  it('withdraws a pending request when the ticket is solved', () => {
    expect(outcomeAction({ ...base, to: 'DONE', request: req('PENDING') })).toBe('withdraw')
  })
  it('withdraws a pending request when the ticket is archived', () => {
    expect(outcomeAction({ ...base, archiving: true, request: req('PENDING') })).toBe('withdraw')
  })
  it('leaves a pending request alone on hold', () => {
    expect(outcomeAction({ ...base, to: 'ON_HOLD', request: req('PENDING') })).toBeNull()
  })
  it('records a valid outcome when L2 solved an unsampled approved request', () => {
    expect(outcomeAction({ ...base, from: 'ESCALATED_TO_L2', to: 'DONE_BY_L2', request: req('APPROVED') })).toBe('outcomeValid')
  })
  it('does nothing for a sampled request', () => {
    expect(outcomeAction({ ...base, from: 'ESCALATED_TO_L2', to: 'DONE_BY_L2', request: req('APPROVED', { sampled: true }) })).toBeNull()
  })
  it('flags an admin when an approved ticket left L2 and was solved as Done', () => {
    expect(outcomeAction({ ...base, to: 'DONE', request: req('APPROVED'), wasAtL2Since: true })).toBe('flagAdmin')
  })
  it('does not flag when a reviewer already ruled', () => {
    expect(outcomeAction({ ...base, to: 'DONE', request: req('APPROVED', { hasReviewerEntry: true }), wasAtL2Since: true })).toBeNull()
  })
  it('does nothing without a request', () => {
    expect(outcomeAction({ ...base, to: 'DONE', request: null })).toBeNull()
  })
  it('records no outcome when a reviewer already ruled', () => {
    expect(outcomeAction({ ...base, from: 'ESCALATED_TO_L2', to: 'DONE_BY_L2', request: req('APPROVED', { hasReviewerEntry: true }) })).toBeNull()
  })
  it('records no outcome twice', () => {
    expect(outcomeAction({ ...base, from: 'ESCALATED_TO_L2', to: 'DONE_BY_L2', request: req('APPROVED', { hasOutcomeEntry: true }) })).toBeNull()
  })
  it('does not flag when the ticket never left L2', () => {
    expect(outcomeAction({ ...base, to: 'DONE', request: req('APPROVED'), wasAtL2Since: false })).toBeNull()
  })
  it('ignores a withdrawn request', () => {
    expect(outcomeAction({ ...base, to: 'DONE', request: req('WITHDRAWN'), wasAtL2Since: true })).toBeNull()
  })
  it('records nothing for a self-approved request: it never counts', () => {
    const r = req('APPROVED', { selfApproved: true })
    expect(outcomeAction({ ...base, from: 'ESCALATED_TO_L2', to: 'DONE_BY_L2', request: r })).toBeNull()
    expect(outcomeAction({ ...base, to: 'DONE', request: r, wasAtL2Since: true })).toBeNull()
  })
  it('ignores outcome and flag branches on an archive-only change', () => {
    const r = req('APPROVED')
    expect(outcomeAction({ ...base, from: 'DONE_BY_L2', to: 'DONE_BY_L2', archiving: true, request: r })).toBeNull()
    expect(outcomeAction({ ...base, from: 'DONE', to: 'DONE', archiving: true, request: r, wasAtL2Since: true })).toBeNull()
  })
})
