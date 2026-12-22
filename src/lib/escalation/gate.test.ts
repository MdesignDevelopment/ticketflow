import { describe, expect, it } from 'vitest'
import { GATE_MESSAGE, isDirectEscalation } from './gate'

describe('isDirectEscalation', () => {
  it('blocks a move to L2 from another status', () => {
    expect(isDirectEscalation('IN_PROGRESS', 'ESCALATED_TO_L2')).toBe(true)
  })
  it('allows a ticket already at L2 to be re-sent unchanged', () => {
    expect(isDirectEscalation('ESCALATED_TO_L2', 'ESCALATED_TO_L2')).toBe(false)
  })
  it('blocks a new ticket created at L2', () => {
    expect(isDirectEscalation(null, 'ESCALATED_TO_L2')).toBe(true)
  })
  it('ignores updates that send no status', () => {
    expect(isDirectEscalation('IN_PROGRESS', undefined)).toBe(false)
  })
  it('ignores moves to other statuses', () => {
    expect(isDirectEscalation('IN_PROGRESS', 'DONE')).toBe(false)
  })
  it('points engineers to Request L2', () => {
    expect(GATE_MESSAGE).toContain('Request L2')
  })
})
