import { describe, expect, it } from 'vitest'
import { missingPartLines, requestPill } from './escalation-view'

describe('requestPill', () => {
  it('maps each request state to its words and tone', () => {
    expect(requestPill({ state: 'PENDING', autoWithdrawn: false, assigneeName: null, deciderName: null }))
      .toEqual({ tone: 'info', label: 'L2 request pending' })
    expect(requestPill({ state: 'APPROVED', autoWithdrawn: false, assigneeName: null, deciderName: 'Sara' }))
      .toEqual({ tone: 'success', label: 'Approved for L2' })
    expect(requestPill({ state: 'ASSIGNED', autoWithdrawn: false, assigneeName: 'Tom', deciderName: 'Sara' }))
      .toEqual({ tone: 'info', label: 'Assigned to Tom' })
    expect(requestPill({ state: 'SOLVED_BY_REVIEWER', autoWithdrawn: false, assigneeName: null, deciderName: 'Sara' }))
      .toEqual({ tone: 'neutral', label: 'Taken over by Sara' })
    expect(requestPill({ state: 'SENT_BACK', autoWithdrawn: false, assigneeName: null, deciderName: 'Sara' }))
      .toEqual({ tone: 'warning', label: 'Sent back' })
  })

  it('says why a request was withdrawn by the system', () => {
    expect(requestPill({ state: 'WITHDRAWN', autoWithdrawn: false, assigneeName: null, deciderName: null }))
      .toEqual({ tone: 'neutral', label: 'Withdrawn' })
    expect(requestPill({ state: 'WITHDRAWN', autoWithdrawn: true, assigneeName: null, deciderName: null }))
      .toEqual({ tone: 'neutral', label: 'Withdrawn: solved at L1' })
  })

  it('falls back to a plain word when a name is gone', () => {
    expect(requestPill({ state: 'ASSIGNED', autoWithdrawn: false, assigneeName: null, deciderName: null }).label)
      .toBe('Assigned to an engineer')
    expect(requestPill({ state: 'SOLVED_BY_REVIEWER', autoWithdrawn: false, assigneeName: null, deciderName: null }).label)
      .toBe('Taken over by a reviewer')
  })
})

describe('missingPartLines', () => {
  it('lists what did not count, in a fixed order, without the cap marker', () => {
    expect(missingPartLines(['complete', 'l1Time', 'otherCap'])).toEqual([
      'The team usually solves this topic at L1.',
      'A solution for this topic is in the Library. Check it first.',
      'Ask the team for help first.',
    ])
  })

  it('is empty when every part counted', () => {
    expect(missingPartLines(['complete', 'l1Time', 'uncommonAtL1', 'noSolution', 'helpAsked'])).toEqual([])
  })
})
