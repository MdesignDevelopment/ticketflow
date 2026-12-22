import { describe, it, expect } from 'vitest'
import type { EngineerData, EngineerStat } from '../types'
import {
  bestPracticeFinding, busiestAreSlowest, completionFinding, daysPhrase, daysRange, decisionFindings, headLine, isAboveTeamRate,
  isLowDone, shareSegments, shortNames, speedFinding, ticketsHref, topShare, versusDays, versusDone, versusEsc, workloadFinding,
  workloadTakeaway,
} from './findings'

const PERIOD = { from: '2026-01-01', to: '2026-12-17' }

function eng(id: string, name: string, total: number, open: number, escalated: number, avgDays: number, over: Partial<EngineerStat> = {}): EngineerStat {
  const done = total - open
  return {
    id, name, email: `${id}@example.com`, total, done, open,
    donePct: Math.round((done / total) * 100), escalated, escalationPct: Math.round((escalated / total) * 100),
    avgDays, resolvedWithDays: avgDays > 0 ? done : 0,
    cat1: total, cat2: 0, cat3: 0, onHold: 0, ongoing: open, notStarted: 0, waitingL2: 0,
    ...over,
  }
}

/** The 2026 figures of the design. */
const ENGINEERS: EngineerStat[] = [
  eng('abd', 'Abdellah EL Bahli', 688, 62, 110, 6.2),
  eng('bra', 'Brahim Amjif', 683, 49, 82, 6.1),
  eng('you', 'Younesse Ait Ouarab', 322, 7, 26, 2.8),
  eng('iss', 'Issam El-farissi', 185, 29, 26, 1.1),
  eng('zaf', 'zafivavaly mahaligny durnaud', 183, 16, 15, 0.7),
  eng('mor', 'Morad ELFerdousy', 144, 1, 1, 0.5),
  eng('moh', 'Mohamed amin HAJJOUM', 45, 6, 3, 0.5),
]

function data(byEngineer = ENGINEERS, over: Partial<EngineerData> = {}): EngineerData {
  const total = byEngineer.reduce((n, e) => n + e.total, 0)
  const done = byEngineer.reduce((n, e) => n + e.done, 0)
  const escalated = byEngineer.reduce((n, e) => n + e.escalated, 0)
  return {
    kpis: {} as EngineerData['kpis'],
    team: {
      engineers: byEngineer.length, total, done, open: total - done, escalated,
      donePct: total ? Math.round((done / total) * 1000) / 10 : 0,
      escalationPct: total ? Math.round((escalated / total) * 1000) / 10 : 0,
      avgDays: 4.3,
    },
    byEngineer,
    others: [eng('adm', 'Admin', 1, 1, 0, 0)],
    ...over,
  }
}

describe('figures', () => {
  it('takes the top 2 from three engineers up', () => {
    const top = topShare(ENGINEERS, 2250)
    expect(top.k).toBe(2)
    expect(top.count).toBe(1371)
    expect(top.pct).toBe(61)
    expect(topShare(ENGINEERS.slice(0, 2), 1371).k).toBe(1)
  })

  it('gives the range of average days over engineers who resolved a ticket', () => {
    expect(daysRange(ENGINEERS)).toEqual({ min: 0.5, max: 6.2 })
    expect(daysRange([eng('x', 'X', 3, 3, 0, 0)])).toBeNull()
  })

  it('writes the head line with the left-out account', () => {
    expect(headLine(data(), 'year', PERIOD)).toBe('1 Jan – 17 Dec 2026. 7 engineers. The Admin account (1 ticket) is left out of team averages.')
    expect(headLine(null, 'year', PERIOD)).toBe('1 Jan – 17 Dec 2026.')
    expect(headLine(data(ENGINEERS, { others: [] }), 'all', PERIOD)).toBe('All time, up to 17 Dec 2026. 7 engineers.')
    const two = data(ENGINEERS, { others: [eng('a', 'Admin', 1, 1, 0, 0), eng('b', 'Dev team', 2, 0, 0, 1)] })
    expect(headLine(two, 'year', PERIOD)).toContain('2 other accounts (3 tickets) are left out of team averages.')
  })

  it('names the five busiest and groups the rest in grey', () => {
    const seg = shareSegments(ENGINEERS, 2250)
    expect(seg).toHaveLength(6)
    expect(seg[0]).toMatchObject({ label: 'Abdellah EL Bahli', count: 688, pct: 30.6, color: 'var(--chart-1)' })
    expect(seg[5]).toMatchObject({ label: 'Morad ELFerdousy, Mohamed amin HAJJOUM', count: 189, pct: 8.4, grouped: true })
    const many = [...ENGINEERS, eng('z', 'Zed', 10, 0, 0, 1)]
    expect(shareSegments(many, 2260)[5].label).toBe('3 others')
    expect(shareSegments(ENGINEERS.slice(0, 3), 1693)).toHaveLength(3)
  })

  it('shortens names, keeping two words when a first name is shared', () => {
    const names = shortNames([...ENGINEERS, eng('mm', 'Mohamed Maroc', 2, 0, 0, 1)])
    expect(names.get('abd')).toBe('Abdellah')
    expect(names.get('moh')).toBe('Mohamed amin')
    expect(names.get('mm')).toBe('Mohamed Maroc')
  })

  it('links to the engineers\u2019 tickets of the period, optionally the open ones', () => {
    const href = ticketsHref(['abd', 'bra'], PERIOD, true)
    const q = new URLSearchParams(href.split('?')[1])
    expect(q.get('engineerFilter')).toBe('abd,bra')
    expect(q.get('startDate')).toBe('2026-01-01,2026-12-17')
    expect(q.get('status')).toBe('NOT_YET_STARTED,IN_PROGRESS,ON_HOLD,ESCALATED_TO_L2,REOPENED')
    expect(ticketsHref(['abd'], PERIOD)).not.toContain('status=')
  })
})

describe('flags and comparisons', () => {
  const { team } = data()

  it('marks rates above the team escalation rate', () => {
    expect(team.escalationPct).toBe(11.7)
    expect(ENGINEERS.filter(e => isAboveTeamRate(e, team)).map(e => e.id)).toEqual(['abd', 'bra', 'iss'])
  })

  it('marks done rates more than 5 points under the team', () => {
    expect(ENGINEERS.filter(e => isLowDone(e, team)).map(e => e.id)).toEqual(['iss', 'moh'])
  })

  it('compares with the team in words', () => {
    const you = ENGINEERS[2]
    expect(versusDone(you, team)).toEqual({ word: 'better', good: true })
    expect(versusDays(you, team)).toEqual({ word: 'faster', good: true })
    expect(versusEsc(you, team)).toEqual({ word: 'lower', good: true })
    expect(versusDays(ENGINEERS[0], team)).toEqual({ word: 'slower', good: false })
    expect(versusDone({ ...you, donePct: 92.4 } as EngineerStat, { ...team, donePct: 92.4 })).toEqual({ word: 'same', good: null })
  })

  it('says days in words', () => {
    expect(daysPhrase(0.5)).toBe('half a day')
    expect(daysPhrase(0.3)).toBe('under half a day')
    expect(daysPhrase(0.8)).toBe('under a day')
    expect(daysPhrase(2.8)).toBe('2.8 days')
  })
})

describe('needs a decision', () => {
  it('flags two engineers carrying most of the work', () => {
    const f = workloadFinding(data(), PERIOD)!
    expect(f.alarm).toBe(true)
    expect(f.title).toBe('Two engineers carry 61% of the work')
    expect(f.text).toBe('Abdellah EL Bahli (688) and Brahim Amjif (683) also hold 111 of the 170 unfinished tickets. One absence would stall the queue.')
    expect(f.action?.label).toBe('Rebalance assignments')
  })

  it('leaves workload out when the work is spread', () => {
    const even = ENGINEERS.map(e => ({ ...e, total: 100, done: 90, open: 10 }))
    expect(workloadFinding(data(even), PERIOD)).toBeNull()
  })

  it('sees that the busiest are the slowest, and their share of escalations', () => {
    expect(busiestAreSlowest(ENGINEERS)).toBe(true)
    const f = speedFinding(data(), PERIOD)!
    expect(f.eyebrow).toBe('Speed and escalation')
    expect(f.title).toBe('The busiest engineers are the slowest')
    expect(f.text).toBe('6.2 and 6.1 days on average against 0.5–2.8 for the others, and they make about 190 of the 263 escalations. Check whether they get the harder tickets.')
    expect(f.action?.label).toBe('Compare ticket mix')
  })

  it('falls back to the slowest engineer when far above the team', () => {
    const rows = [eng('a', 'Ann Lee', 300, 10, 10, 1), eng('b', 'Bob Ray', 200, 10, 10, 1.2), eng('c', 'Cy Fox', 100, 5, 5, 6)]
    const f = speedFinding(data(rows, { team: { ...data(rows).team, avgDays: 2 } }), PERIOD)!
    expect(f.title).toBe('Cy Fox takes 6 days to resolve')
  })

  it('names the lowest done rate', () => {
    const f = completionFinding(data(), PERIOD)!
    expect(f.title).toBe('Issam El-farissi completes 84%')
    expect(f.text).toBe('The lowest done rate in the team, with 14% escalated and 29 tickets still open out of 185.')
    expect(f.action?.label).toBe('Review open tickets with Issam')
  })

  it('finds a best practice, with a mail to plan the session', () => {
    const f = bestPracticeFinding(data())!
    expect(f.title).toBe('Morad ELFerdousy: 99% done in half a day')
    expect(f.text).toBe('On 144 tickets, with 1% escalated. Find out how they work and share it with the team.')
    expect(f.action?.href).toBe('mailto:mor@example.com?subject=Knowledge%20session')
    const noMail = data(ENGINEERS.map(e => ({ ...e, email: undefined })))
    expect(bestPracticeFinding(noMail)!.action).toBeNull()
  })

  it('keeps the fixed order and the section takeaway', () => {
    expect(decisionFindings(data(), PERIOD).map(f => f.key)).toEqual(['workload', 'speed', 'completion', 'bestPractice'])
    expect(workloadTakeaway(data())).toBe('Volume sits with two people, and so do the slow resolutions and most escalations.')
    expect(decisionFindings(data([]), PERIOD)).toEqual([])
  })
})
