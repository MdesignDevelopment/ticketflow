import { describe, expect, it } from 'vitest'
import { helpKey, isComputedKey, onHoldKey } from './notification-keys'

describe('notification keys', () => {
  it('name the item and the moment it started', () => {
    const ms = Date.parse('2026-12-21T10:00:00.000Z')
    expect(helpKey('abc123', '2026-12-21T10:00:00.000Z')).toBe(`help:abc123:${ms}`)
    expect(onHoldKey('abc123', new Date(ms))).toBe(`hold:abc123:${ms}`)
  })
  it('a new help request on the same ticket gets a new key', () => {
    expect(helpKey('t1', '2026-12-21T10:00:00Z')).not.toBe(helpKey('t1', '2026-12-22T10:00:00Z'))
  })
  it('accepts only well-formed keys from the client', () => {
    expect(isComputedKey(helpKey('abc123', '2026-12-21T10:00:00Z'))).toBe(true)
    expect(isComputedKey('hold:abc123:1')).toBe(true)
    expect(isComputedKey('other:abc:1')).toBe(false)
    expect(isComputedKey('help:abc')).toBe(false)
    expect(isComputedKey(42)).toBe(false)
  })
})
