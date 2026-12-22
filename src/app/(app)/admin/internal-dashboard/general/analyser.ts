/**
 * "Partner action items": the subcontractors and design partners whose figures in the second half of the period
 * call for a decision. Pure, unit-tested; ADMIN only (the data's `parties` is empty for other roles).
 *
 * Every signal is measured in one currency, excess tickets: how many more escalations, late resolutions or
 * open tickets a partner caused than the team average would predict for its volume. The strongest signal
 * of each partner names its decision; partners are ranked by it.
 *
 *  - Escalations: rate at least 1.5 × the team's, 8+ escalations. Excess = escalated − team rate × received.
 *  - Promise:     within-promise rate 5+ points under the team's, 20+ resolved. Excess = late − team-rate late.
 *  - Backlog:     open now at least 1.5 × its share of the volume, 10+ open. Excess = open − expected.
 *                 Where it sits decides the step: mostly waiting at L2 and escalating above average, it joins the
 *                 escalation decision (the cause); mostly at L2 otherwise, chase L2; mostly at L1, clear them.
 *  - Growth:      volume up 40%+ and 8+ more a month. Weighted ×0.25: new volume is work, not yet a fault.
 */
import { fmtN, fmtNum } from '@/app/(app)/dashboard/trends/format'
import type { GeneralData, Party, PartyMonth } from './types'
import { monthEnd } from './build'
import type { Halves } from './model'

export const MIN_RECEIVED = 30
export const MAX_SHOWN = 3
const OPEN_L1 = 'NOT_YET_STARTED,IN_PROGRESS,ON_HOLD,REOPENED'

export type SignalKind = 'escalation' | 'promise' | 'backlog' | 'growth'
export interface PartyDecision {
  key: string
  party: Party
  signal: SignalKind
  title: string
  facts: string[]
  /** Excess tickets (weighted): the ranking. */
  excess: number
  alarm: boolean
  action: { label: string; href: string }
}

type Sums = Pick<PartyMonth, 'received' | 'escalated' | 'timed' | 'withinPromise'>
const zero = (): Sums => ({ received: 0, escalated: 0, timed: 0, withinPromise: 0 })
function sums(months: PartyMonth[], inHalf: Set<string>): Sums {
  const s = zero()
  for (const m of months) {
    if (!inHalf.has(m.month)) continue
    s.received += m.received
    s.escalated += m.escalated
    s.timed += m.timed
    s.withinPromise += m.withinPromise
  }
  return s
}
const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)
const p0 = (n: number) => `${fmtN(Math.round(n))}%`

export const kindLabel = (p: Party) => (p.kind === 'subcontractor' ? 'Subcontractor' : 'Design partner')

/** The partner's tickets in the ticket list. */
export function partyHref(p: Party, extra: Record<string, string>): string {
  const q = new URLSearchParams({ [p.kind === 'subcontractor' ? 'subcontractor' : 'partner']: p.variants.join(','), ...extra })
  return `/tickets?${q.toString()}`
}

export function partyDecisions(data: GeneralData, h: Halves, max = MAX_SHOWN): PartyDecision[] {
  const A = new Set(h.a.map(m => m.month))
  const B = new Set(h.b.map(m => m.month))
  const bRange = `${h.b[0].month}-01,${monthEnd(h.b[h.b.length - 1].month)}`
  const team = h.b.reduce((s, m) => ({
    received: s.received + m.received, escalated: s.escalated + m.escalated, timed: s.timed + m.timed, withinPromise: s.withinPromise + m.withinPromise,
  }), zero())
  const teamEsc = pct(team.escalated, team.received)
  const teamPromise = pct(team.withinPromise, team.timed)

  const found: PartyDecision[] = []
  for (const p of data.parties) {
    const a = sums(p.months, A)
    const b = sums(p.months, B)
    if (b.received < MIN_RECEIVED) continue
    const name = p.name
    const share = pct(b.received, team.received)
    const signals: Omit<PartyDecision, 'key' | 'party'>[] = []

    // Escalations
    const escB = pct(b.escalated, b.received)
    if (b.escalated >= 8 && escB >= teamEsc * 1.5) {
      const escA = pct(a.escalated, a.received)
      signals.push({
        signal: 'escalation',
        title: `Review escalations with ${name}`,
        excess: b.escalated - (teamEsc / 100) * b.received,
        alarm: escB >= teamEsc * 2,
        facts: [
          a.received >= 20 ? `Escalation rate ${p0(escA)} → ${p0(escB)} (all partners ${fmtNum(Math.round(teamEsc * 10) / 10)}%)` : `Escalation rate ${p0(escB)}, all partners ${fmtNum(Math.round(teamEsc * 10) / 10)}%`,
          `${p0(share)} of tickets, ${p0(pct(b.escalated, team.escalated))} of escalations`,
        ],
        action: { label: 'Review escalations', href: partyHref(p, { status: 'ESCALATED_TO_L2,DONE_BY_L2', startDate: bRange }) },
      })
    }

    // Promise
    const promB = pct(b.withinPromise, b.timed)
    if (b.timed >= 20 && promB <= teamPromise - 5) {
      const late = b.timed - b.withinPromise
      signals.push({
        signal: 'promise',
        title: `Look into ${name}'s slow tickets`,
        excess: late - ((100 - teamPromise) / 100) * b.timed,
        alarm: promB <= teamPromise - 15,
        facts: [
          `${p0(promB)} within promise (all partners ${p0(teamPromise)})`,
          `${fmtN(late)} of ${fmtN(b.timed)} resolved late`,
        ],
        action: { label: 'See their tickets', href: partyHref(p, { status: 'DONE,DONE_BY_L2', startDate: bRange }) },
      })
    }

    // Backlog: where the open tickets sit decides the step.
    const expected = (share / 100) * data.backlogNow
    if (p.openNow >= 10 && p.openNow >= expected * 1.5) {
      const excess = p.openNow - expected
      const atL2 = p.waitingL2 * 2 >= p.openNow
      const backlogFact = `${fmtN(p.openNow)} open now, ${p0(pct(p.openNow, data.backlogNow))} of the backlog${atL2 ? `, ${p.waitingL2 === p.openNow ? 'all' : fmtN(p.waitingL2)} waiting at L2` : ''}`
      const esc = signals.find(s => s.signal === 'escalation')
      if (atL2 && esc) {
        // The queue at L2 is the escalations' doing: one decision, ranked on both.
        esc.excess += excess
        esc.alarm = esc.alarm || p.openNow >= expected * 2.5
        esc.facts = [esc.facts[0], backlogFact, esc.facts[1]]
      } else if (atL2) {
        signals.push({
          signal: 'backlog',
          title: `Chase L2 on ${name}'s escalations`,
          excess,
          alarm: p.openNow >= expected * 2.5,
          facts: [backlogFact, `${p0(share)} of tickets`],
          action: { label: 'See waiting tickets', href: partyHref(p, { status: 'ESCALATED_TO_L2' }) },
        })
      } else {
        signals.push({
          signal: 'backlog',
          title: `Clear ${name}'s open tickets`,
          excess,
          alarm: p.openNow >= expected * 2.5,
          facts: [backlogFact, `${p0(share)} of tickets`, ...(p.waitingL2 > 0 ? [`${fmtN(p.waitingL2)} of them waiting at L2`] : [])],
          action: { label: 'See open tickets', href: partyHref(p, { status: OPEN_L1 }) },
        })
      }
    }

    // Growth
    const perA = h.a.length ? a.received / h.a.length : 0
    const perB = b.received / h.b.length
    if (perA >= 10 && perB >= perA * 1.4 && perB - perA >= 8) {
      signals.push({
        signal: 'growth',
        title: `Plan training for ${name}`,
        excess: (perB - perA) * h.b.length * 0.25,
        alarm: false,
        facts: [
          `${fmtNum(Math.round(perA * 10) / 10)} → ${fmtNum(Math.round(perB * 10) / 10)} tickets a month`,
          `${p0(share)} of tickets now`,
        ],
        action: { label: 'See their tickets', href: partyHref(p, { startDate: bRange }) },
      })
    }

    if (!signals.length) continue
    const top = signals.sort((x, y) => y.excess - x.excess)[0]
    found.push({ ...top, key: `${p.kind}|${p.name}`, party: p })
  }

  // One row per name: a subcontractor working on its own designs shows up as both kinds.
  const seen = new Set<string>()
  return found
    .filter(d => d.excess > 0)
    .sort((x, y) => y.excess - x.excess)
    .filter(d => {
      const k = d.party.name.toUpperCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .slice(0, max)
}

export function decisionsSubtitle(h: Halves, n: number): string {
  return n ? `${h.bLabel}, strongest first` : `No subcontractor or design partner stands out in ${h.bLabel}.`
}

