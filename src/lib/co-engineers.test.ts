import { describe, expect, it } from 'vitest'
import { canJoin, canManageCoEngineers, canWithdraw, creditedEngineerId, idsForHistory, namesText, parseCoEngineerIds } from './co-engineers'

describe('creditedEngineerId', () => {
  it('credits a solved ticket to whoever marked it solved', () => {
    expect(creditedEngineerId({ status: 'DONE', engineerId: 'owner', solvedById: 'helper' })).toBe('helper')
    expect(creditedEngineerId({ status: 'DONE_BY_L2', engineerId: 'owner', solvedById: 'helper' })).toBe('helper')
  })
  it('keeps the owner for tickets solved before the solver was recorded', () => {
    expect(creditedEngineerId({ status: 'DONE', engineerId: 'owner', solvedById: null })).toBe('owner')
  })
  it('credits an open ticket to its owner, even after an earlier solve (reopened)', () => {
    expect(creditedEngineerId({ status: 'REOPENED', engineerId: 'owner', solvedById: 'helper' })).toBe('owner')
    expect(creditedEngineerId({ status: 'IN_PROGRESS', engineerId: 'owner' })).toBe('owner')
  })
})

describe('permissions', () => {
  const ticket = { engineerId: 'owner', helpRequestedAt: new Date(), coEngineerIds: ['helper'] }
  it('lets admins and the owner manage co-engineers', () => {
    expect(canManageCoEngineers({ id: 'x', role: 'ADMIN' }, ticket)).toBe(true)
    expect(canManageCoEngineers({ id: 'owner', role: 'ENGINEER' }, ticket)).toBe(true)
    expect(canManageCoEngineers({ id: 'other', role: 'ENGINEER' }, ticket)).toBe(false)
  })
  it('lets a co-engineer withdraw from an open ticket only', () => {
    expect(canWithdraw({ id: 'helper' }, { status: 'IN_PROGRESS', coEngineerIds: ['helper'] })).toBe(true)
    expect(canWithdraw({ id: 'helper' }, { status: 'DONE', coEngineerIds: ['helper'] })).toBe(false)
    expect(canWithdraw({ id: 'owner' }, { status: 'IN_PROGRESS', coEngineerIds: ['helper'] })).toBe(false)
  })
  it('does not let a co-engineer manage co-engineers', () => {
    expect(canManageCoEngineers({ id: 'helper', role: 'ENGINEER' }, ticket)).toBe(false)
  })
  it('lets another engineer join only a ticket that asks for help', () => {
    expect(canJoin({ id: 'other', role: 'ENGINEER' }, ticket)).toBe(true)
    expect(canJoin({ id: 'other', role: 'ENGINEER' }, { ...ticket, helpRequestedAt: null })).toBe(false)
  })
  it('does not let the owner, a current co-engineer or an external user join', () => {
    expect(canJoin({ id: 'owner', role: 'ENGINEER' }, ticket)).toBe(false)
    expect(canJoin({ id: 'helper', role: 'ENGINEER' }, ticket)).toBe(false)
    expect(canJoin({ id: 'ext', role: 'EXTERN_PLUS' }, ticket)).toBe(false)
  })
})

describe('parseCoEngineerIds', () => {
  it('dedupes, trims and drops the owner', () => {
    expect(parseCoEngineerIds(['a', ' a ', 'owner', '', 'b'], 'owner')).toEqual(['a', 'b'])
  })
  it('rejects anything but a list of strings', () => {
    expect(parseCoEngineerIds('a,b', 'owner')).toBeNull()
    expect(parseCoEngineerIds([1], 'owner')).toBeNull()
  })
})

describe('text helpers', () => {
  it('stores ids sorted, null when empty', () => {
    expect(idsForHistory(['b', 'a'])).toBe('a,b')
    expect(idsForHistory([])).toBeNull()
  })
  it('joins names for a sentence', () => {
    expect(namesText(['Ann'])).toBe('Ann')
    expect(namesText(['Ann', 'Bob'])).toBe('Ann and Bob')
    expect(namesText(['Ann', 'Bob', 'Cy'])).toBe('Ann, Bob and Cy')
  })
})
