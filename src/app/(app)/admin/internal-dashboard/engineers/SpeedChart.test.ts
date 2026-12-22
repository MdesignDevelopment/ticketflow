import { describe, it, expect } from 'vitest'
import { hitBubble, type Bubble } from './SpeedChart'

const bubble = (id: string, cx: number, cy: number, r: number): Bubble => ({ id, cx, cy, r, name: id, detail: '' })

describe('hitBubble', () => {
  const big = bubble('big', 100, 100, 20)
  const small = bubble('small', 110, 100, 5)
  const far = bubble('far', 300, 100, 5)

  it('picks the bubble under the point', () => {
    expect(hitBubble([big, far], 95, 100)?.id).toBe('big')
  })

  it('prefers the smaller bubble where two overlap (it is drawn on top)', () => {
    expect(hitBubble([big, small], 110, 100)?.id).toBe('small')
  })

  it('takes a point just beside a bubble, the nearest edge first', () => {
    expect(hitBubble([far], 311, 100)?.id).toBe('far')
    expect(hitBubble([bubble('a', 0, 0, 5), bubble('b', 20, 0, 5)], 8, 0)?.id).toBe('a')
  })

  it('returns null away from every bubble', () => {
    expect(hitBubble([big, far], 200, 200)).toBeNull()
  })
})
