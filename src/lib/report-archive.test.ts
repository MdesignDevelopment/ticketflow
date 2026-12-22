import { describe, expect, it } from 'vitest'
import { formatSizeKb } from './report-archive'

describe('formatSizeKb', () => {
  it('rounds up and never shows 0 KB', () => {
    expect(formatSizeKb(0)).toBe('1 KB')
    expect(formatSizeKb(1)).toBe('1 KB')
    expect(formatSizeKb(1024)).toBe('1 KB')
    expect(formatSizeKb(1025)).toBe('2 KB')
    expect(formatSizeKb(2_500_000)).toBe('2,442 KB')
  })
})
