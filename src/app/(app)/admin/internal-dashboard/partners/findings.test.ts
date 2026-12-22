import { describe, it, expect } from 'vitest'
import type { PartnerData } from '../types'
import {
  buildModel, complexityFinding, complexitySubject, concentrationFinding, dataQualityFinding, decisionFindings, headLine,
  otherSubcos, ownShare, partnersSource, raisersTakeaway, sharedFinding, sharedPartners, ticketsHref, topShare, topSubcos,
} from './findings'

const PERIOD = { from: '2026-01-01', to: '2026-12-17' }
type Row = PartnerData['matrix'][number]
const r = (subco: string, designPartner: string, count: number, escalated = 0): Row => ({ subco, designPartner, count, escalated })

// Shaped like the real data: UNIT-T on other partners' designs, WKF through three subcontractors, duplicate spellings.
const ROWS: Row[] = [
  r('UNIT-T', 'BYON', 212, 80), r('UNIT-T', 'YUNGO', 183, 60), r('UNIT-T', 'UNIT-T', 144, 20), r('UNIT-T', 'ESC', 124, 19), r('UNIT-T', 'KEEN WISE', 1),
  r('CIRCET', 'CIRCET', 402, 20), r('CIRCET', 'KEEN WISE', 129, 5), r('CIRCET', 'HETA', 78, 3),
  r('CAS-VOS', 'CAS-VOS', 329, 10), r('CAS-VOS', 'HETA', 122, 4), r('CAS-VOS', 'KEEN WISE', 4),
  r('BESIX', 'BESIX', 275, 10), r('BESIX', 'WKF', 161, 5), r('BESIX', 'FIFTHNET', 13),
  r('ZTE', 'ZTE', 255, 8), r('ZTE', 'Alphatelecom', 63, 2), r('ZTE', 'ALPHATELECOM', 2), r('ZTE', 'WKF', 34), r('ZTE', 'A-NET', 1),
  r('FYBER49', 'FYBER49', 248, 5),
  r('HUBICON', 'WKF', 170, 4), r('HUBICON', 'HUBICON', 20),
  r('EQUANS', 'EQUANS', 172, 3),
  r('A-NET', 'A-NET', 167, 2),
  r('JACOPS', 'Cyient', 40), r('JACOPS', 'CYIENT', 10), r('JACOPS', 'JACOPS', 77),
  r('Denys', 'WKF', 65), r('DENYS', 'WKF', 1),
  r('(Blank)', 'Unknown', 11), r('Unknown', 'Unknown', 1),
]
const M = buildModel({ matrix: ROWS })

describe('buildModel', () => {
  it('merges spellings and names a group by its most used one', () => {
    const zte = M.subcos.find(x => x.name === 'ZTE')!
    expect(zte.links.map(l => l.name)).toEqual(['ZTE', 'Alphatelecom', 'WKF', 'A-NET'])
    expect(zte.links[1].count).toBe(65)
    expect(M.subcos.find(x => x.name === 'Denys')!.total).toBe(66)
    expect(M.subcos.find(x => x.name === 'Denys')!.variants).toEqual(['Denys', 'DENYS'])
  })
  it('folds blank and Unknown into one Unknown entry', () => {
    const unknown = M.subcos.filter(x => x.unknown)
    expect(unknown).toHaveLength(1)
    expect(unknown[0]).toMatchObject({ name: 'Unknown', total: 12 })
    expect(M.unknownPartnerTickets).toBe(12)
  })
  it('counts own designs and lists duplicates', () => {
    expect(M.subcos.find(x => x.name === 'UNIT-T')).toMatchObject({ total: 664, own: 144 })
    expect(M.duplicatePartners).toEqual([['Alphatelecom', 'ALPHATELECOM'], ['Cyient', 'CYIENT']])
    expect(M.duplicateSubcos).toEqual([['Denys', 'DENYS']])
  })
})

describe('figures', () => {
  it('top 3 share of every ticket', () => {
    const t = topShare(M)
    expect(t.top.map(x => x.name)).toEqual(['UNIT-T', 'CIRCET', 'CAS-VOS'])
    expect(t.count).toBe(1728)
    expect(t.pct).toBe(Math.round((1728 / M.total) * 100))
  })
  it('names nine subcontractors and groups the rest, Unknown included', () => {
    expect(topSubcos(M)).toHaveLength(9)
    expect(otherSubcos(M).map(x => x.name)).toEqual(['JACOPS', 'Denys', 'Unknown'])
  })
  it('own design work of the top 9', () => {
    const o = ownShare(M)
    expect(o.n).toBe(9)
    expect(o.own).toBe(144 + 402 + 329 + 275 + 255 + 248 + 20 + 172 + 167)
  })
  it('describes the partner list', () => {
    expect(partnersSource(M)).toBe(`${M.listedPartners} listed: 2 duplicate names and Unknown`)
    expect(partnersSource(buildModel({ matrix: [r('A', 'A', 1)] }))).toBe('No duplicate or unknown names')
  })
  it('the head line', () => {
    expect(headLine('all', { from: '2004-01-01', to: '2026-12-17' })).toMatch(/^All time, 1 Jan 2004 – 17 Dec 2026\. A subcontractor raises/)
    expect(headLine('year', PERIOD)).toMatch(/^1 Jan – 17 Dec 2026\./)
    expect(headLine('year', { from: '', to: '' })).toBe('')
  })
  it('the who-raises takeaway names the subcontractors mostly on other designs', () => {
    expect(raisersTakeaway(M)).toMatch(/^Nine subcontractors raise \d+% of tickets\. Most work mainly on their own designs; UNIT-T and HUBICON mostly do not\.$/)
  })
  it('links to the subcontractor tickets, every spelling', () => {
    const denys = M.subcos.find(x => x.name === 'Denys')!
    const q = new URLSearchParams(ticketsHref([denys], PERIOD, true).split('?')[1])
    expect(q.get('subcontractor')).toBe('Denys,DENYS')
    expect(q.get('status')).toBe('ESCALATED_TO_L2,DONE_BY_L2')
    expect(q.get('startDate')).toBe('2026-01-01,2026-12-17')
  })
})

describe('shared partners', () => {
  it('partners reached through two or more of the top 9, from those subcontractors only', () => {
    const shared = sharedPartners(M)
    expect(shared[0]).toMatchObject({ name: 'WKF', total: 365 })
    expect(shared[0].subcos.map(l => l.name)).toEqual(['HUBICON', 'BESIX', 'ZTE'])
    expect(shared.map(p => p.name)).toEqual(['WKF', 'HETA', 'A-NET', 'KEEN WISE'])
  })
  it('the finding picks the partner with the most subcontractors', () => {
    const f = sharedFinding(M)!
    expect(f.title).toBe('WKF designs reach us through three subcontractors')
    expect(f.text).toBe('HUBICON, BESIX and ZTE. HETA, A-NET and KEEN WISE also come through more than one. One set of partner docs would serve every team.')
  })
})

describe('findings', () => {
  it('concentration', () => {
    const f = concentrationFinding(M, PERIOD)!
    expect(f.title).toMatch(/^Three subcontractors raise \d+% of tickets$/)
    expect(f.text).toBe('UNIT-T (664), CIRCET (609) and CAS-VOS (455). Training and onboarding time pays off most with these three.')
  })
  it('no concentration when the volume is spread', () => {
    const even = buildModel({ matrix: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map(n => r(n, n, 10)) })
    expect(concentrationFinding(even, PERIOD)).toBeNull()
  })
  it('complexity: UNIT-T, flagged when it escalates more than average', () => {
    expect(complexitySubject(M)?.name).toBe('UNIT-T')
    const f = complexityFinding(M, PERIOD)!
    expect(f.title).toBe('UNIT-T works for five design partners')
    expect(f.text).toMatch(/^78% of its tickets are on other partners' designs: BYON, YUNGO, ESC, KEEN WISE\. It also escalates 27% of its tickets, against \d+% overall\.$/)
    expect(f.alarm).toBe(true)
    expect(f.action?.label).toBe('Split UNIT-T escalations by partner')
  })
  it('data quality: duplicates and Unknown', () => {
    const f = dataQualityFinding(M)!
    expect(f.title).toBe('The partner list has duplicates')
    expect(f.text).toBe('Alphatelecom and ALPHATELECOM, Cyient and CYIENT are counted apart in the data, and 12 tickets show Unknown. This page merges the spellings; filters and other reports still split them. Subcontractors too: Denys and DENYS.')
    expect(f.action?.href).toBe('/tickets?partner=ALPHATELECOM%2CCYIENT')
  })
  it('data quality: Unknown only', () => {
    const f = dataQualityFinding(buildModel({ matrix: [r('A', 'A', 5), r('A', 'Unknown', 1)] }))!
    expect(f.title).toBe('1 ticket shows an Unknown partner')
    expect(f.action?.href).toBe('/tickets?partnerUnknown=1')
  })
  it('all four, in order; none for clean, even data', () => {
    expect(decisionFindings(M, PERIOD).map(f => f.key)).toEqual(['concentration', 'complexity', 'shared', 'dataQuality'])
    expect(decisionFindings(buildModel({ matrix: [r('A', 'A', 5), r('B', 'B', 5)] }), PERIOD)).toEqual([])
  })
})
