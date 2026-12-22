import { describe, expect, it } from 'vitest'
import { NO_TOPIC, splitTopics, topicsForCounting } from '@/lib/ticket-topics'

describe('splitTopics', () => {
  it('splits the stored ", " list', () => {
    expect(splitTopics('YAML error, Import issue')).toEqual(['YAML error', 'Import issue'])
  })
  it('trims, drops empties and duplicates', () => {
    expect(splitTopics(' A ,, B,A ')).toEqual(['A', 'B'])
  })
  it('returns [] for null, undefined and blank', () => {
    expect(splitTopics(null)).toEqual([])
    expect(splitTopics(undefined)).toEqual([])
    expect(splitTopics('  ')).toEqual([])
  })
})

describe('topicsForCounting', () => {
  it('counts a ticket without a topic under "No topic"', () => {
    expect(topicsForCounting(null)).toEqual([NO_TOPIC])
    expect(topicsForCounting('A, B')).toEqual(['A', 'B'])
  })
})
