import { describe, it, expect } from 'vitest'
import { categoryBands, groupedBars, lineSegments, niceScale, yFor } from './chart-geometry'

const box = { left: 20, top: 20, width: 400, height: 100 }

describe('niceScale', () => {
  it('rounds up to a readable maximum', () => {
    expect(niceScale(37).max).toBe(40)
    expect(niceScale(37).ticks).toEqual([0, 10, 20, 30, 40])
    expect(niceScale(4).max).toBe(4)
    expect(niceScale(101).max).toBe(150)
  })
  it('handles empty data', () => {
    expect(niceScale(0)).toMatchObject({ max: 1 })
    expect(niceScale(NaN).ticks[0]).toBe(0)
  })
})

describe('bands and bars', () => {
  it('splits the box into equal columns', () => {
    const b = categoryBands(4, box)
    expect(b.map(x => x.center)).toEqual([70, 170, 270, 370])
    expect(b[3].x1).toBe(420)
  })
  it('puts the bar tops on the scale and the bottoms on the baseline', () => {
    const bars = groupedBars([[10, 20], [5, 0]], box, 20)
    const tallest = bars.find(b => b.value === 20)!
    expect(tallest.y).toBe(20)
    expect(tallest.height).toBe(100)
    expect(bars.find(b => b.series === 1 && b.category === 1)!.height).toBe(0)
    expect(yFor(10, 20, box)).toBe(70)
    // series sit side by side inside their column
    const [a, b] = bars.filter(x => x.category === 0)
    expect(b.x).toBeGreaterThan(a.x + a.width - 0.001)
    expect(a.x + a.width / 2).toBeLessThan(120)
  })
})

describe('lineSegments', () => {
  it('breaks the line at unavailable weeks', () => {
    const segs = lineSegments([null, 4, 6, null, 8], box, 8)
    expect(segs.map(s => s.map(p => p.index))).toEqual([[1, 2], [4]])
    expect(segs[1][0].y).toBe(20)
  })
  it('returns nothing when all values are unavailable', () => {
    expect(lineSegments([null, null], box, 5)).toEqual([])
  })
})
