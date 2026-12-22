/**
 * The Engineers tab's sentences, flags and "Needs a decision" findings.
 * Pure functions over /api/admin/engineers (EngineerData): no I/O, safe on server and client, unit-tested.
 * Team figures cover engineers only; other accounts holding tickets (`others`) are left out of them.
 */
import type { DecisionProps } from '@/components/dashboard/ReportBlocks'
import { compactRange, countWord } from '@/app/(app)/dashboard/trends/findings'
import { fmtN, fmtNum, joinNames } from '@/app/(app)/dashboard/trends/format'
import { formatYmd } from '@/lib/time-frames'
import type { EngineerData, EngineerStat, EngineerTeam } from '../types'

export type Period = { from: string; to: string }

const s = (n: number, one: string, many = `${one}s`) => `${fmtN(n)} ${n === 1 ? one : many}`
const sum = (rows: EngineerStat[], key: 'total' | 'done' | 'open' | 'escalated') => rows.reduce((n, r) => n + r[key], 0)

/** Fewer tickets than this and an engineer's rates are too noisy for a finding. */
export const MIN_TICKETS = 20
/** A done rate this many points under the team's is marked low. */
export const LOW_DONE_GAP = 5
/** A best practice: at least this done rate. */
export const BEST_DONE_PCT = 95

export const donePctOf = (e: EngineerStat) => (e.total > 0 ? (e.done / e.total) * 100 : 0)
export const escPctOf = (e: EngineerStat) => (e.total > 0 ? (e.escalated / e.total) * 100 : 0)
const hasDays = (e: EngineerStat) => e.resolvedWithDays > 0

/** Escalates a larger share of tickets than the team as a whole. */
export const isAboveTeamRate = (e: EngineerStat, team: EngineerTeam) => team.total > 0 && escPctOf(e) > team.escalationPct
/** Done rate more than LOW_DONE_GAP points under the team's. */
export const isLowDone = (e: EngineerStat, team: EngineerTeam) => team.total > 0 && e.total > 0 && donePctOf(e) < team.donePct - LOW_DONE_GAP

// ─── Names and links ─────────────────────────────────────────────────────────

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name

/** Short labels (first name; the first two words when a first name is shared), by engineer id. */
export function shortNames(rows: EngineerStat[]): Map<string, string> {
  const counts = new Map<string, number>()
  for (const r of rows) counts.set(firstName(r.name).toLowerCase(), (counts.get(firstName(r.name).toLowerCase()) ?? 0) + 1)
  return new Map(rows.map(r => {
    const first = firstName(r.name)
    return [r.id, (counts.get(first.toLowerCase()) ?? 0) > 1 ? r.name.trim().split(/\s+/).slice(0, 2).join(' ') : first]
  }))
}

/** Every status that is not done. */
export const OPEN_STATUSES = ['NOT_YET_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'ESCALATED_TO_L2', 'REOPENED']

/** These engineers' tickets started in the period, in the ticket list; `open` keeps the unfinished ones. */
export function ticketsHref(ids: string[], period: Period, open = false): string {
  const q = new URLSearchParams({ engineerFilter: ids.join(','), startDate: `${period.from},${period.to}` })
  if (open) q.set('status', OPEN_STATUSES.join(','))
  return `/tickets?${q.toString()}`
}

// ─── Head and figures ────────────────────────────────────────────────────────

/** The line under the title: the period, how many engineers, and which accounts are left out. */
export function headLine(data: Pick<EngineerData, 'team' | 'others'> | null, quick: string, period: Period): string {
  if (!period.from || !period.to) return ''
  const range = quick === 'all' ? `All time, up to ${formatYmd(period.to)}.` : `${compactRange(period.from, period.to)}.`
  if (!data) return range
  let line = `${range} ${s(data.team.engineers, 'engineer')}.`
  const { others } = data
  if (others.length === 1) line += ` The ${others[0].name} account (${s(others[0].total, 'ticket')}) is left out of team averages.`
  else if (others.length > 1) line += ` ${fmtN(others.length)} other accounts (${s(sum(others, 'total'), 'ticket')}) are left out of team averages.`
  return line
}

/** The busiest engineers: the top 2 from three engineers up, else the top one. */
export function topShare(rows: EngineerStat[], total: number) {
  const k = rows.length >= 3 ? 2 : Math.min(1, rows.length)
  const top = rows.slice(0, k)
  const count = sum(top, 'total')
  return { k, top, count, pct: total > 0 ? Math.round((count / total) * 100) : 0 }
}

/** Lowest and highest average days to resolve, over engineers who resolved a ticket with a date. */
export function daysRange(rows: EngineerStat[]): { min: number; max: number } | null {
  const days = rows.filter(hasDays).map(e => e.avgDays)
  return days.length ? { min: Math.min(...days), max: Math.max(...days) } : null
}

export const fmtRange = (r: { min: number; max: number }) => (r.min === r.max ? fmtNum(r.min) : `${fmtNum(r.min)}–${fmtNum(r.max)}`)

const ORDINAL = ['', '1st', '2nd', '3rd']
export const ordinal = (n: number) => ORDINAL[n] ?? `${fmtN(n)}th`

// ─── Who handles the tickets ─────────────────────────────────────────────────

export const SHARE_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']
export const OTHERS_COLOR = 'var(--ink-muted)'

export interface ShareSegment { key: string; label: string; count: number; pct: number; color: string; grouped: boolean }

/** One percent with one decimal: 30.6. */
const pct1 = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0)

/** Up to five named engineers, one colour each; the rest grouped in grey (named when two at most). */
export function shareSegments(rows: EngineerStat[], total: number): ShareSegment[] {
  const named = rows.slice(0, SHARE_COLORS.length)
  const rest = rows.slice(SHARE_COLORS.length)
  const segments: ShareSegment[] = named.map((e, i) => ({
    key: e.id, label: e.name, count: e.total, pct: pct1(e.total, total), color: SHARE_COLORS[i], grouped: false,
  }))
  if (rest.length > 0) {
    const count = sum(rest, 'total')
    segments.push({
      key: 'others',
      label: rest.length <= 2 ? rest.map(e => e.name).join(', ') : `${fmtN(rest.length)} others`,
      count, pct: pct1(count, total), color: OTHERS_COLOR, grouped: true,
    })
  }
  return segments
}

export const evenSplitNote = (n: number) => (n >= 2 ? `An even split would be about ${fmtN(Math.round(100 / n))}% each.` : '')

// ─── Comparisons with the team ───────────────────────────────────────────────

export interface Versus { word: string; good: boolean | null }

const compare = (value: number, team: number, higher: string, lower: string, higherIsGood: boolean): Versus => {
  if (value === team) return { word: 'same', good: null }
  const up = value > team
  return { word: up ? higher : lower, good: up === higherIsGood }
}

/** As shown: the engineer's whole percent against the team's one-decimal figure. */
export const versusDone = (e: EngineerStat, team: EngineerTeam) => compare(e.donePct, team.donePct, 'better', 'lower', true)
export const versusDays = (e: EngineerStat, team: EngineerTeam) => compare(e.avgDays, team.avgDays, 'slower', 'faster', false)
export const versusEsc = (e: EngineerStat, team: EngineerTeam) => compare(e.escalationPct, team.escalationPct, 'higher', 'lower', false)

// ─── Sentences ───────────────────────────────────────────────────────────────

/** The two busiest engineers are slower than every other engineer who resolved a ticket. */
export function busiestAreSlowest(rows: EngineerStat[]): boolean {
  if (rows.length < 3) return false
  const busy = rows.slice(0, 2)
  const rest = rows.slice(2).filter(hasDays)
  if (!busy.every(hasDays) || rest.length === 0) return false
  return Math.min(...busy.map(e => e.avgDays)) > Math.max(...rest.map(e => e.avgDays))
}

export function workloadTakeaway(data: EngineerData): string {
  const rows = data.byEngineer
  if (rows.length === 0) return 'No engineer handled a ticket in this period.'
  if (rows.length < 3) return rows.length === 1 ? 'One engineer handled every ticket of this period.' : 'Two engineers share the tickets of this period.'
  const top = topShare(rows, data.team.total)
  const slow = busiestAreSlowest(rows)
  if (top.pct < 50) return slow ? 'Volume is spread across the team, but the busiest engineers are the slowest.' : 'Volume is spread across the team.'
  const mostEsc = data.team.escalated > 0 && sum(top.top, 'escalated') * 2 > data.team.escalated
  const tail = slow && mostEsc ? ', and so do the slow resolutions and most escalations.'
    : slow ? ', and so do the slow resolutions.'
    : mostEsc ? ', and so do most escalations.'
    : '.'
  return `Volume sits with two people${tail}`
}

/** "about 190" for 192; small counts stay exact. */
const about = (n: number) => {
  if (n < 50) return fmtN(n)
  const r = Math.round(n / 10) * 10
  return r === n ? fmtN(n) : `about ${fmtN(r)}`
}

/** "half a day", "under a day", "2.8 days". */
export function daysPhrase(d: number): string {
  if (d < 0.5) return 'under half a day'
  if (d === 0.5) return 'half a day'
  if (d < 1) return 'under a day'
  if (d === 1) return 'a day'
  return `${fmtNum(d)} days`
}

// ─── Needs a decision ────────────────────────────────────────────────────────

export type FindingKey = 'workload' | 'speed' | 'completion' | 'bestPractice'
export interface Finding extends DecisionProps { key: FindingKey }

/** The two busiest carry an outsized share: at least half the work, or 1.5 times an even split. */
export function workloadFinding(data: EngineerData, period: Period): Finding | null {
  const rows = data.byEngineer
  if (rows.length < 3 || data.team.total === 0) return null
  const top = topShare(rows, data.team.total)
  const even = (2 / rows.length) * 100
  if (top.pct < 50 && top.pct < even * 1.5) return null
  const [a, b] = top.top
  const held = sum(top.top, 'open')
  const open = data.team.open
  const text = open === 0
    ? `${a.name} (${fmtN(a.total)}) and ${b.name} (${fmtN(b.total)}) have no unfinished ticket left.`
    : held * 2 >= open
      ? `${a.name} (${fmtN(a.total)}) and ${b.name} (${fmtN(b.total)}) also hold ${fmtN(held)} of the ${fmtN(open)} unfinished tickets. One absence would stall the queue.`
      : `${a.name} (${fmtN(a.total)}) and ${b.name} (${fmtN(b.total)}) hold ${fmtN(held)} of the ${fmtN(open)} unfinished tickets.`
  return {
    key: 'workload',
    eyebrow: 'Workload',
    icon: 'users',
    alarm: top.pct >= 50,
    title: `Two engineers carry ${fmtN(top.pct)}% of the work`,
    text,
    action: held > 0 ? { label: 'Rebalance assignments', href: ticketsHref([a.id, b.id], period, true) } : null,
  }
}

/** The busiest are the slowest; else the slowest engineer when far above the team. */
export function speedFinding(data: EngineerData, period: Period): Finding | null {
  const rows = data.byEngineer
  const { team } = data
  const base = { key: 'speed' as const, icon: 'clock' as const, alarm: false }
  if (busiestAreSlowest(rows)) {
    const [a, b] = rows
    const range = daysRange(rows.slice(2))!
    const esc = a.escalated + b.escalated
    const escPart = team.escalated > 0 && esc * 2 > team.escalated ? `, and they make ${about(esc)} of the ${fmtN(team.escalated)} escalations` : ''
    return {
      ...base,
      eyebrow: escPart ? 'Speed and escalation' : 'Speed',
      title: 'The busiest engineers are the slowest',
      text: `${fmtNum(a.avgDays)} and ${fmtNum(b.avgDays)} days on average against ${fmtRange(range)} for the others${escPart}. Check whether they get the harder tickets.`,
      action: { label: 'Compare ticket mix', href: ticketsHref([a.id, b.id], period) },
    }
  }
  if (team.avgDays <= 0) return null
  const slowest = rows.filter(e => e.total >= MIN_TICKETS && hasDays(e)).sort((x, y) => y.avgDays - x.avgDays)[0]
  if (!slowest || slowest.avgDays < Math.max(1, team.avgDays * 1.5)) return null
  return {
    ...base,
    eyebrow: 'Speed',
    title: `${slowest.name} takes ${fmtNum(slowest.avgDays)} days to resolve`,
    text: `Against ${fmtNum(team.avgDays)} for the team, on ${s(slowest.total, 'ticket')} with ${fmtN(slowest.escalationPct)}% escalated. Check whether these are harder tickets.`,
    action: { label: 'Compare ticket mix', href: ticketsHref([slowest.id], period) },
  }
}

/** The lowest done rate, when it is well under the team's. */
export function completionFinding(data: EngineerData, period: Period): Finding | null {
  const { team } = data
  const lowest = data.byEngineer.filter(e => e.total >= MIN_TICKETS).sort((x, y) => donePctOf(x) - donePctOf(y) || y.open - x.open)[0]
  if (!lowest || !isLowDone(lowest, team)) return null
  return {
    key: 'completion',
    eyebrow: 'Completion',
    icon: 'list-checks',
    alarm: false,
    title: `${lowest.name} completes ${fmtN(lowest.donePct)}%`,
    text: `The lowest done rate in the team, with ${fmtN(lowest.escalationPct)}% escalated and ${s(lowest.open, 'ticket')} still open out of ${fmtN(lowest.total)}.`,
    action: lowest.open > 0 ? { label: `Review open tickets with ${firstName(lowest.name)}`, href: ticketsHref([lowest.id], period, true) } : null,
  }
}

/** Nearly everything done, fast and with few escalations: worth sharing with the team. */
export function bestPracticeFinding(data: EngineerData): Finding | null {
  const { team } = data
  if (team.total === 0) return null
  const best = data.byEngineer
    .filter(e => e.total >= MIN_TICKETS && hasDays(e) && donePctOf(e) >= BEST_DONE_PCT && escPctOf(e) <= team.escalationPct && e.avgDays <= team.avgDays)
    .sort((x, y) => donePctOf(y) - donePctOf(x) || x.avgDays - y.avgDays || y.total - x.total)[0]
  if (!best) return null
  return {
    key: 'bestPractice',
    eyebrow: 'Best practice',
    icon: 'circle-check',
    alarm: false,
    title: `${best.name}: ${fmtN(best.donePct)}% done in ${daysPhrase(best.avgDays)}`,
    text: `On ${s(best.total, 'ticket')}, with ${fmtN(best.escalationPct)}% escalated. Find out how they work and share it with the team.`,
    action: best.email ? { label: 'Plan a knowledge session', href: `mailto:${best.email}?subject=${encodeURIComponent('Knowledge session')}` } : null,
  }
}

/** The findings in their fixed order (workload, speed, completion, best practice); missing ones are left out. */
export function decisionFindings(data: EngineerData, period: Period): Finding[] {
  return [
    workloadFinding(data, period),
    speedFinding(data, period),
    completionFinding(data, period),
    bestPracticeFinding(data),
  ].filter((f): f is Finding => f !== null)
}

export const findingsTakeaway = (n: number) => `${countWord(n)} ${n === 1 ? 'finding' : 'findings'} from this period, each with the next step.`

/** "Abdellah EL Bahli and Brahim Amjif" */
export const names = (rows: EngineerStat[]) => joinNames(rows.map(r => r.name))
