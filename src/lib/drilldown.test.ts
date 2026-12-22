import { describe, it, expect } from 'vitest'
import { toDrilldownRow, type DrilldownTicket } from './drilldown'

const base: DrilldownTicket = {
  id: 't1',
  ticketNumber: 'TF-1',
  designPartner: 'Acme',
  issueTopic: '  Routing  ',
  status: 'OPEN',
  engineer: { name: 'Eve' },
  receivedAt: null,
  createdAt: new Date('2026-03-02T09:00:00Z'), // Monday
  solvedAt: null,
  actualEnd: null,
}

describe('toDrilldownRow', () => {
  it('falls back to createdAt when receivedAt is missing, and trims the topic', () => {
    const r = toDrilldownRow(base, new Date('2026-03-02T15:00:00Z'))
    expect(r.receivedAt).toBe('2026-03-02T09:00:00.000Z')
    expect(r.topic).toBe('Routing')
    expect(r.owner).toBe('Eve')
    expect(r.ageDays).toBe(0)
  })

  it('uses receivedAt over createdAt', () => {
    const r = toDrilldownRow({ ...base, receivedAt: new Date('2026-03-04T09:00:00Z') }, new Date('2026-03-06T09:00:00Z'))
    expect(r.receivedAt).toBe('2026-03-04T09:00:00.000Z')
    expect(r.ageDays).toBe(2)
  })

  it('counts an open ticket up to now', () => {
    expect(toDrilldownRow(base, new Date('2026-03-09T09:00:00Z')).ageDays).toBe(5)
  })

  it('stops a done ticket at solvedAt', () => {
    const r = toDrilldownRow({ ...base, status: 'DONE', solvedAt: new Date('2026-03-04T10:00:00Z') }, new Date('2026-04-01T09:00:00Z'))
    expect(r.ageDays).toBe(2)
  })

  it('uses actualEnd (end of that Brussels day) when a done ticket has no solvedAt', () => {
    const r = toDrilldownRow({ ...base, status: 'DONE_BY_L2', actualEnd: new Date('2026-03-05T00:00:00Z') }, new Date('2026-04-01T09:00:00Z'))
    expect(r.ageDays).toBe(3)
  })

  it('counts a weekend-received ticket from Monday', () => {
    const r = toDrilldownRow({ ...base, createdAt: new Date('2026-03-07T10:00:00Z') }, new Date('2026-03-10T09:00:00Z')) // Sat -> Tue
    expect(r.ageDays).toBe(1)
  })

  it('returns a null topic when blank', () => {
    expect(toDrilldownRow({ ...base, issueTopic: '   ' }, new Date('2026-03-02T15:00:00Z')).topic).toBeNull()
  })
})
