/**
 * The Partners tab's model, sentences and "Needs a decision" findings.
 * Pure functions over /api/admin/partners (PartnerData.matrix): no I/O, safe on server and client, unit-tested.
 *
 * A subcontractor raises the ticket; the design partner owns the design it is about. Spellings of one name
 * (Cyient / CYIENT) are merged; blank and "Unknown" are one Unknown entry, left out of counts and findings.
 * A subcontractor's "own designs" are tickets whose design partner has the same name.
 */
import type { DecisionProps } from '@/components/dashboard/ReportBlocks'
import { compactRange, countWord } from '@/app/(app)/dashboard/trends/findings'
import { fmtN, joinNames } from '@/app/(app)/dashboard/trends/format'
import type { PartnerData } from '../types'

export type Period = { from: string; to: string }

/** Subcontractors named in the table and the shared-partner chart; the rest are grouped. */
export const TOP_SUBCOS = 9
/** Fewer tickets than this and a subcontractor's mix is too small for a finding. */
export const MIN_TICKETS = 50
/** Shared design partners shown in the chart. */
export const MAX_SHARED = 6

const s = (n: number, one: string, many = `${one}s`) => `${fmtN(n)} ${n === 1 ? one : many}`
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const lower = (w: string) => w.toLowerCase()

// ─── Names ───────────────────────────────────────────────────────────────────

export const UNKNOWN = 'Unknown'
const UNKNOWN_KEY = '\u0000unknown'

/** Spelling-insensitive key: trimmed, single spaces, upper case. */
export const nameKey = (raw: string) => raw.trim().replace(/\s+/g, ' ').toUpperCase()
export const isUnknownName = (raw: string) => ['', 'UNKNOWN', '(BLANK)'].includes(nameKey(raw))
const keyOf = (raw: string) => (isUnknownName(raw) ? UNKNOWN_KEY : nameKey(raw))

// ─── Model ───────────────────────────────────────────────────────────────────

export interface Link { key: string; name: string; count: number }
export interface Party {
  key: string
  /** The spelling used most often; "Unknown" for blank and Unknown. */
  name: string
  /** Raw spellings, most used first (for ticket-list links). */
  variants: string[]
  unknown: boolean
  total: number
  escalated: number
  /** The other side: a subcontractor's design partners, or a partner's subcontractors; most tickets first. */
  links: Link[]
}
export interface Subco extends Party {
  /** Tickets on the subcontractor's own designs. */
  own: number
  escalationPct: number
}
export interface Model {
  total: number
  escalated: number
  /** Most tickets first, Unknown included. */
  subcos: Subco[]
  partners: Party[]
  /** Raw design-partner spellings, Unknown ones included. */
  listedPartners: number
  /** Spellings of one name, most used first. */
  duplicatePartners: string[][]
  duplicateSubcos: string[][]
  /** Tickets whose design partner is blank or Unknown. */
  unknownPartnerTickets: number
}

interface Group { key: string; spellings: Map<string, number>; total: number; escalated: number; links: Map<string, number> }

function add(groups: Map<string, Group>, key: string, raw: string, count: number, escalated: number, other: string) {
  let g = groups.get(key)
  if (!g) groups.set(key, (g = { key, spellings: new Map(), total: 0, escalated: 0, links: new Map() }))
  g.spellings.set(raw, (g.spellings.get(raw) ?? 0) + count)
  g.total += count
  g.escalated += escalated
  g.links.set(other, (g.links.get(other) ?? 0) + count)
}

const bySize = <T extends { total: number; name: string }>(a: T, b: T) => b.total - a.total || a.name.localeCompare(b.name)

export function buildModel(data: Pick<PartnerData, 'matrix'>): Model {
  const subs = new Map<string, Group>()
  const ptrs = new Map<string, Group>()
  for (const m of data.matrix) {
    const sk = keyOf(m.subco)
    const pk = keyOf(m.designPartner)
    add(subs, sk, m.subco, m.count, m.escalated ?? 0, pk)
    add(ptrs, pk, m.designPartner, m.count, m.escalated ?? 0, sk)
  }
  const spellings = (g: Group) => [...g.spellings].sort((a, b) => b[1] - a[1]).map(([raw]) => raw)
  const nameOf = (g: Group) => (g.key === UNKNOWN_KEY ? UNKNOWN : spellings(g)[0].trim())
  const subName = new Map([...subs.values()].map(g => [g.key, nameOf(g)]))
  const ptrName = new Map([...ptrs.values()].map(g => [g.key, nameOf(g)]))
  const linksOf = (g: Group, names: Map<string, string>): Link[] =>
    [...g.links].map(([key, count]) => ({ key, name: names.get(key) ?? key, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  const party = (g: Group, names: Map<string, string>, other: Map<string, string>): Party => ({
    key: g.key, name: names.get(g.key)!, variants: spellings(g), unknown: g.key === UNKNOWN_KEY,
    total: g.total, escalated: g.escalated, links: linksOf(g, other),
  })

  const subcos: Subco[] = [...subs.values()].map(g => ({
    ...party(g, subName, ptrName),
    own: g.key === UNKNOWN_KEY ? 0 : g.links.get(g.key) ?? 0,
    escalationPct: pct(g.escalated, g.total),
  })).sort(bySize)
  const partners = [...ptrs.values()].map(g => party(g, ptrName, subName)).sort(bySize)

  const dups = (groups: Map<string, Group>) => [...groups.values()]
    .filter(g => g.key !== UNKNOWN_KEY && g.spellings.size > 1)
    .sort((a, b) => b.total - a.total)
    .map(g => spellings(g).map(v => v.trim()))
  const unknownPtr = ptrs.get(UNKNOWN_KEY)
  return {
    total: subcos.reduce((n, x) => n + x.total, 0),
    escalated: subcos.reduce((n, x) => n + x.escalated, 0),
    subcos,
    partners,
    listedPartners: [...ptrs.values()].reduce((n, g) => n + g.spellings.size, 0),
    duplicatePartners: dups(ptrs),
    duplicateSubcos: dups(subs),
    unknownPartnerTickets: unknownPtr?.total ?? 0,
  }
}

export const knownSubcos = (m: Model) => m.subcos.filter(x => !x.unknown)
export const knownPartners = (m: Model) => m.partners.filter(x => !x.unknown)
/** The named rows of the table: the busiest known subcontractors. */
export const topSubcos = (m: Model) => knownSubcos(m).slice(0, TOP_SUBCOS)
/** Every row after the named ones (Unknown included). */
export const otherSubcos = (m: Model) => {
  const top = new Set(topSubcos(m).map(x => x.key))
  return m.subcos.filter(x => !top.has(x.key))
}

// ─── Links ───────────────────────────────────────────────────────────────────

/** These subcontractors' tickets started in the period, in the ticket list; `escalated` keeps the escalated ones. */
export function ticketsHref(subcos: Pick<Party, 'variants'>[], period: Period, escalated = false): string {
  const names = [...new Set(subcos.flatMap(x => x.variants).map(v => v.trim()).filter(Boolean))]
  const q = new URLSearchParams()
  if (escalated) q.set('status', 'ESCALATED_TO_L2,DONE_BY_L2')
  if (names.length) q.set('subcontractor', names.join(','))
  q.set('startDate', `${period.from},${period.to}`)
  return `/tickets?${q.toString()}`
}

// ─── Head and figures ────────────────────────────────────────────────────────

export function headLine(quick: string, period: Period): string {
  if (!period.from || !period.to) return ''
  return `${quick === 'all' ? 'All time, ' : ''}${compactRange(period.from, period.to)}. A subcontractor raises the ticket; the design partner owns the design it is about.`
}

/** The k busiest known subcontractors and their share of every ticket. */
export function topShare(m: Model, k = 3) {
  const top = knownSubcos(m).slice(0, k)
  const count = top.reduce((n, x) => n + x.total, 0)
  return { top, count, pct: pct(count, m.total) }
}

/** Tickets of the named subcontractors on their own designs. */
export function ownShare(m: Model) {
  const top = topSubcos(m)
  const total = top.reduce((n, x) => n + x.total, 0)
  const own = top.reduce((n, x) => n + x.own, 0)
  return { n: top.length, own, total, pct: pct(own, total) }
}

/** "28 listed: 2 duplicate names and Unknown" */
export function partnersSource(m: Model): string {
  const extra = m.duplicatePartners.reduce((n, d) => n + d.length - 1, 0)
  const parts = [
    ...(extra > 0 ? [s(extra, 'duplicate name')] : []),
    ...(m.unknownPartnerTickets > 0 ? [UNKNOWN] : []),
  ]
  return parts.length ? `${fmtN(m.listedPartners)} listed: ${joinNames(parts)}` : 'No duplicate or unknown names'
}

const otherShare = (x: Subco) => (x.total > 0 ? (x.total - x.own) / x.total : 0)
const mainlyOwn = (x: Subco) => x.own * 2 > x.total

/** "Nine subcontractors raise 84% of tickets. Most work mainly on their own designs; UNIT-T and HUBICON mostly do not." */
export function raisersTakeaway(m: Model): string {
  const top = topSubcos(m)
  if (top.length === 0) return 'No subcontractor is known for the tickets of this period.'
  const count = top.reduce((n, x) => n + x.total, 0)
  const first = otherSubcos(m).length > 0
    ? `${countWord(top.length)} ${top.length === 1 ? 'subcontractor raises' : 'subcontractors raise'} ${fmtN(pct(count, m.total))}% of tickets.`
    : `${countWord(top.length)} ${top.length === 1 ? 'subcontractor raises' : 'subcontractors raise'} every ticket.`
  const rest = top.filter(x => !mainlyOwn(x))
  const second = rest.length === 0 ? `${top.length === 1 ? 'It works' : 'All work'} mainly on their own designs.`
    : rest.length * 2 < top.length ? `Most work mainly on their own designs; ${joinNames(rest.map(x => x.name))} mostly ${rest.length === 1 ? 'does' : 'do'} not.`
    : `Most work mainly on other partners' designs.`
  return `${first} ${second}`
}

// ─── Shared design partners ────────────────────────

export interface SharedPartner { key: string; name: string; total: number; subcos: Link[] }

/** Known design partners that reach us through two or more of the named subcontractors; most tickets first. */
export function sharedPartners(m: Model): SharedPartner[] {
  const top = new Set(topSubcos(m).map(x => x.key))
  return knownPartners(m)
    .map(p => {
      const subcos = p.links.filter(l => top.has(l.key))
      return { key: p.key, name: p.name, total: subcos.reduce((n, l) => n + l.count, 0), subcos }
    })
    .filter(p => p.subcos.length >= 2)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

export const sharedTakeaway = (shared: SharedPartner[]) => (shared.length
  ? 'The same design questions come from different teams here. Fix them once for all of them.'
  : 'Each design partner reaches us through one subcontractor.')

// ─── Needs a decision ────────────────────────────────────────────────────────

export type FindingKey = 'concentration' | 'complexity' | 'shared' | 'dataQuality'
export interface Finding extends DecisionProps { key: FindingKey }

/** The three busiest subcontractors raise an outsized share: at least 30%, and 1.5 times an even split. */
export function concentrationFinding(m: Model, period: Period): Finding | null {
  const known = knownSubcos(m)
  if (known.length < 4 || m.total === 0) return null
  const top = topShare(m, 3)
  if (top.pct < 30 || top.pct < (3 / known.length) * 150) return null
  return {
    key: 'concentration',
    eyebrow: 'Concentration',
    icon: 'users',
    alarm: false,
    title: `Three subcontractors raise ${fmtN(top.pct)}% of tickets`,
    text: `${joinNames(top.top.map(x => `${x.name} (${fmtN(x.total)})`))}. Training and onboarding time pays off most with these three.`,
    action: { label: 'Plan subcontractor training', href: ticketsHref(top.top, period) },
  }
}

/** The subcontractor working mostly on other partners' designs, for three partners or more. */
export function complexitySubject(m: Model): Subco | null {
  return knownSubcos(m)
    .filter(x => x.total >= MIN_TICKETS && !mainlyOwn(x) && x.links.filter(l => l.key !== UNKNOWN_KEY).length >= 3)
    .sort((a, b) => otherShare(b) - otherShare(a) || b.total - a.total)[0] ?? null
}

const listNames = (names: string[], max = 5) =>
  names.length <= max ? names.join(', ') : `${names.slice(0, max - 1).join(', ')} and ${fmtN(names.length - max + 1)} more`

export function complexityFinding(m: Model, period: Period): Finding | null {
  const x = complexitySubject(m)
  if (!x) return null
  const partners = x.links.filter(l => l.key !== UNKNOWN_KEY)
  const others = partners.filter(l => l.key !== x.key)
  const overall = pct(m.escalated, m.total)
  const high = x.escalationPct > overall
  return {
    key: 'complexity',
    eyebrow: 'Complexity',
    icon: 'triangle-alert',
    alarm: high,
    title: `${x.name} works for ${lower(countWord(partners.length))} design partners`,
    text: `${fmtN(Math.round(otherShare(x) * 100))}% of its tickets are on other partners' designs: ${listNames(others.map(l => l.name))}.`
      + (high ? ` It also escalates ${fmtN(x.escalationPct)}% of its tickets, against ${fmtN(overall)}% overall.` : ''),
    action: x.escalated > 0
      ? { label: `Split ${x.name} escalations by partner`, href: ticketsHref([x], period, true) }
      : { label: `Review ${x.name} tickets by partner`, href: ticketsHref([x], period) },
  }
}

export function sharedFinding(m: Model): Finding | null {
  const shared = sharedPartners(m)
  if (shared.length === 0) return null
  const pick = [...shared].sort((a, b) => b.subcos.length - a.subcos.length || b.total - a.total)[0]
  const rest = shared.filter(p => p.key !== pick.key)
  const restNames = rest.length <= 3 ? joinNames(rest.map(p => p.name)) : `${rest.slice(0, 3).map(p => p.name).join(', ')} and others`
  return {
    key: 'shared',
    eyebrow: 'Shared partners',
    icon: 'network',
    alarm: false,
    title: `${pick.name} designs reach us through ${lower(countWord(pick.subcos.length))} subcontractors`,
    text: `${joinNames(pick.subcos.map(l => l.name))}.`
      + (rest.length ? ` ${restNames} also ${rest.length === 1 ? 'comes' : 'come'} through more than one.` : '')
      + ' One set of partner docs would serve every team.',
    action: { label: 'Share partner docs across teams', href: '/library' },
  }
}

export function dataQualityFinding(m: Model): Finding | null {
  const dups = m.duplicatePartners
  const unknown = m.unknownPartnerTickets
  if (dups.length === 0 && unknown === 0) return null
  const pairs = dups.map(d => joinNames(d)).join(', ')
  const subPairs = m.duplicateSubcos.map(d => joinNames(d)).join(', ')
  let text = dups.length
    ? `${pairs} ${dups.length === 1 && dups[0].length === 2 ? 'is' : 'are'} counted apart in the data${unknown ? `, and ${s(unknown, 'ticket')} ${unknown === 1 ? 'shows' : 'show'} Unknown` : ''}. This page merges the spellings; filters and other reports still split them.`
    : `${unknown === 1 ? 'It counts' : 'They count'} for no design partner on this page or in other reports.`
  if (subPairs) text += ` Subcontractors too: ${subPairs}.`
  const minor = dups.flatMap(d => d.slice(1))
  return {
    key: 'dataQuality',
    eyebrow: 'Data quality',
    icon: 'list-checks',
    alarm: false,
    title: dups.length ? 'The partner list has duplicates' : `${s(unknown, 'ticket')} ${unknown === 1 ? 'shows' : 'show'} an Unknown partner`,
    text,
    action: minor.length
      ? { label: 'Merge duplicate partners', href: `/tickets?${new URLSearchParams({ partner: minor.join(',') }).toString()}` }
      : { label: 'Fix the Unknown partners', href: '/tickets?partnerUnknown=1' },
  }
}

/** The findings in their fixed order (concentration, complexity, shared partners, data quality); missing ones are left out. */
export function decisionFindings(m: Model, period: Period): Finding[] {
  return [
    concentrationFinding(m, period),
    complexityFinding(m, period),
    sharedFinding(m),
    dataQualityFinding(m),
  ].filter((f): f is Finding => f !== null)
}
