/**
 * The Escalations tab's sentences, flags and "Needs a decision" findings.
 * Pure functions over the two loaders' output (EscData from /api/admin/escalations, L2Data from /api/admin/l2):
 * no I/O, safe on server and client, unit-tested. `l2` is null for EXTERN_PLUS (the L2 loader is ADMIN only)
 * or when it failed: everything built from it is then left out.
 */
import type { DecisionProps } from '@/components/dashboard/ReportBlocks'
import { countWord, monthName, monthShort } from '@/app/(app)/dashboard/trends/findings'
import { fmtN, fmtNum, joinNames } from '@/app/(app)/dashboard/trends/format'
import type { EscData, EscMonth, EscSubco } from '../types'
import type { L2Data, L2WeekPoint } from '../l2/types'

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "28 Sep" for "2026-09-28". */
export const shortDay = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTH_SHORT[Number(ymd.slice(5, 7)) - 1]}`

const s = (n: number, one: string, many = `${one}s`) => `${fmtN(n)} ${n === 1 ? one : many}`
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

export const OPEN_L2_HREF = '/tickets?status=ESCALATED_TO_L2'
const MAX_IDS = 300
/** A drill-down to these tickets in the ticket list (the list accepts up to 300 ids). */
export const idsHref = (ids: string[], fallback = OPEN_L2_HREF) =>
  ids.length > 0 && ids.length <= MAX_IDS ? `/tickets?ids=${ids.map(encodeURIComponent).join(',')}` : fallback

/** A subcontractor's escalated tickets in the period, in the ticket list. */
export function subcoHref(sub: Pick<EscSubco, 'variants'>, period: { from: string; to: string }): string {
  const names = sub.variants.map(v => v.trim()).filter(Boolean)
  const q = new URLSearchParams({ status: 'ESCALATED_TO_L2,DONE_BY_L2', startDate: `${period.from},${period.to}` })
  if (names.length) q.set('subcontractor', [...new Set(names)].join(','))
  return `/tickets?${q.toString()}`
}

// ─── Open queue ──────────────────────────────────────────────────────────────

/** Tickets at L2 now (the age buckets cover every open escalation exactly once). */
export const openNow = (l2: L2Data) => l2.age.buckets.reduce((n, b) => n + b.count, 0)

/** The first week of the trend with a known open count, and the open count now. */
export function queueChange(l2: L2Data): { from: number; to: number; since: string } | null {
  const first = l2.weeks.find(w => w.open != null)
  if (!first?.open) return null
  return { from: first.open.count, to: openNow(l2), since: first.monday }
}

/** The long age bucket (default: "Over a month"). */
export const oldBucket = (l2: L2Data) => l2.age.buckets.find(b => b.key === 'long') ?? { key: 'long', label: '', count: 0, ticketIds: [] }

/** "older than a month" with the agreed edges (20 business days), else "older than N business days". */
export const olderThan = (l2: L2Data) => (l2.edges.long === 20 ? 'older than a month' : `older than ${fmtN(l2.edges.long)} business days`)

/** The subtitle of the weekly open-queue chart: how often the queue fell. */
export function queueSubtitle(weeks: L2WeekPoint[]): string {
  const known = weeks.filter((w): w is L2WeekPoint & { open: NonNullable<L2WeekPoint['open']> } => w.open != null)
  if (known.length < 2) return 'Not enough history yet to show a trend.'
  const first = known[0].open.count
  const last = known[known.length - 1].open.count
  const falls = known.filter((w, i) => i > 0 && w.open.count < known[i - 1].open.count)
  if (falls.length === 0) return last === first ? 'It held level every week.' : 'It rose or held every week.'
  if (falls.length === 1) {
    const w = falls[0]
    const back = w.returned?.count ?? 0
    const why = back > 0 ? `: ${s(back, 'ticket')} returned from L2 in the week of ${shortDay(w.monday)}.` : ` in the week of ${shortDay(w.monday)}.`
    return last > first ? `It only fell once${why}` : `It fell once${why}`
  }
  const trend = last > first ? `Up from ${fmtN(first)} to ${fmtN(last)}` : last < first ? `Down from ${fmtN(first)} to ${fmtN(last)}` : `Back at ${fmtN(last)}`
  return `${trend}; it fell in ${fmtN(falls.length)} of ${fmtN(known.length - 1)} weeks.`
}

/** A round axis for the open-queue line: about three gridlines around the data, not from zero. */
export function queueAxis(values: number[]): { min: number; max: number; step: number } {
  if (values.length === 0) return { min: 0, max: 10, step: 5 }
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const steps = [5, 10, 20, 25, 40, 50, 100, 200, 250, 500, 1000]
  const step = steps.find(x => x * 2 >= hi - lo) ?? 1000
  const min = Math.max(0, Math.floor(lo / step) * step - step)
  let max = Math.ceil(hi / step) * step
  if (max === hi) max += step
  return { min, max, step }
}

// ─── Monthly flow ────────────────────────────────────────────────────────────

/** Resolved at most this share of escalated marks a month as part of the gap. */
const GAP_RATIO = 0.5

export interface GapRun {
  /** Indexes into the monthly series, inclusive. */
  from: number
  to: number
  escalated: number
  resolved: number
}

/**
 * The run of finished months at the end of the series in which L2 resolved at most half of what came in.
 * Null when it is shorter than two months.
 */
export function gapRun(monthly: EscMonth[]): GapRun | null {
  let end = monthly.length - 1
  while (end >= 0 && monthly[end].partial) end--
  let start = end + 1
  for (let i = end; i >= 0; i--) {
    const m = monthly[i]
    if (m.escalated > 0 && m.resolved <= m.escalated * GAP_RATIO) start = i
    else break
  }
  if (end - start + 1 < 2) return null
  const run = monthly.slice(start, end + 1)
  return {
    from: start,
    to: end,
    escalated: run.reduce((n, m) => n + m.escalated, 0),
    resolved: run.reduce((n, m) => n + m.resolved, 0),
  }
}

/** "Aug–Nov" */
export const runLabel = (monthly: EscMonth[], r: GapRun) => `${monthShort(monthly[r.from].month)}–${monthShort(monthly[r.to].month)}`

export function monthlySubtitle(monthly: EscMonth[]): string {
  const run = gapRun(monthly)
  if (run) return `The gap opened in ${monthName(monthly[run.from].month)}.`
  const full = monthly.filter(m => !m.partial && m.escalated > 0)
  const behind = full.filter(m => m.resolved < m.escalated).length
  if (full.length === 0) return 'No escalations in this period.'
  return behind > full.length / 2 ? 'L2 resolves fewer than come in, most months.' : 'L2 keeps up with escalations in most months.'
}

export function flowTakeaway(monthly: EscMonth[]): string {
  const totalIn = monthly.reduce((n, m) => n + m.escalated, 0)
  const totalOut = monthly.reduce((n, m) => n + m.resolved, 0)
  if (totalIn === 0 && totalOut === 0) return 'No ticket went to L2 in this period.'
  const run = gapRun(monthly)
  if (!run) return `${s(totalIn, 'ticket')} went to L2 and L2 resolved ${fmtN(totalOut)} in this period.`
  const months = run.to - run.from + 1
  const perMonth = run.resolved / months
  const out = perMonth <= 5 ? 'a handful' : `about ${fmtN(Math.round(perMonth))}`
  const before = monthly.slice(0, run.from).filter(m => !m.partial)
  const avgBefore = before.length ? before.reduce((n, m) => n + m.escalated, 0) / before.length : null
  const rising = avgBefore != null && run.escalated / months > avgBefore
  if (run.from === 0) return `Since ${monthName(monthly[0].month)}, L2 resolved ${out} a month while escalations kept coming.`
  return `Escalations keep ${rising ? 'rising' : 'coming'} while L2 resolutions fell to ${out} a month after ${monthName(monthly[run.from - 1].month)}.`
}

// ─── Subcontractors ──────────────────────────────────────────────────────────

/** Fewer tickets than this and a subcontractor's rate is too noisy to flag. */
export const MIN_TICKETS = 20
/** Rows shown before "N others". */
export const TOP_SUBCOS = 8

const rateOf = (x: EscSubco) => (x.total > 0 ? (x.escalated / x.total) * 100 : 0)

/** Flagged in the table and the finding: at least twice the average rate, on enough tickets. */
export const isHighRate = (x: EscSubco, averagePct: number) =>
  x.total >= MIN_TICKETS && x.name !== '(Blank)' && averagePct > 0 && rateOf(x) >= averagePct * 2

export const sharePct = (x: EscSubco, all: EscSubco[]) => {
  const total = all.reduce((n, r) => n + r.escalated, 0)
  return total > 0 ? Math.round((x.escalated / total) * 1000) / 10 : 0
}

export function sourcesTakeaway(esc: EscData, l2: L2Data | null): string {
  const rows = esc.bySubcontractor
  if (rows.length === 0) return 'No ticket went to L2 in this period.'
  const big = rows.filter(r => sharePct(r, rows) >= 10)
  const lead = big.length ? big : rows.slice(0, 1)
  const share = Math.round(lead.reduce((n, r) => n + sharePct(r, rows), 0))
  let text = lead.length === 1
    ? `${lead[0].name} sends ${share}% of escalations.`
    : `${countWord(lead.length)} subcontractors send ${share}% of escalations.`
  const topic = l2 ? namedTopics(l2)[0] : undefined
  const open = l2 ? openNow(l2) : 0
  if (topic && open > 0) text += ` ${topic.label} holds ${pct(topic.count, open)}% of the open queue.`
  return text
}

/** Topics of the open queue other than "Other topics" and "No topic". */
export const namedTopics = (l2: L2Data) => l2.byTopic.filter(t => t.label !== 'Other topics' && t.label !== 'No topic')

// ─── Durations ───────────────────────────────────────────────────────────────

export const OVER_14 = 5

export function durationTakeaway(esc: EscData, l2: L2Data | null): string {
  const known = esc.resolutionBuckets.reduce((n, b) => n + b.count, 0)
  const over = esc.resolutionBuckets.find(b => b.sort === OVER_14)?.count ?? 0
  const closes = known === 0 ? null : over * 2 > known ? 'most closures take more than 14 days' : 'most closures take 14 days or less'
  let queue: string | null = null
  if (l2) {
    const open = openNow(l2)
    const by = (k: string) => l2.age.buckets.find(b => b.key === k)?.count ?? 0
    if (open === 0) queue = 'Nothing is waiting at L2'
    else if (by('long') * 2 > open) queue = 'Most of the queue is old'
    else if (by('short') * 2 > open) queue = 'Most of the queue is recent'
    else queue = 'The queue is spread across ages'
  }
  if (queue && closes) return `${queue}, and ${closes}.`
  if (queue) return `${queue}. No escalation was closed by L2 in this period.`
  if (closes) return `${closes[0].toUpperCase()}${closes.slice(1)}.`
  return 'No escalation was closed by L2 in this period.'
}

// ─── Needs a decision ────────────────────────────────────────────────────────

export type FindingKey = 'capacity' | 'subcontractor' | 'ageing' | 'dataQuality'
export interface Finding extends DecisionProps { key: FindingKey }

function queuePhrase(l2: L2Data | null): string {
  const q = l2 ? queueChange(l2) : null
  if (!q || q.from === q.to) return ''
  return ` The open queue ${q.to > q.from ? 'rose' : 'fell'} from ${fmtN(q.from)} to ${fmtN(q.to)} since ${shortDay(q.since)}.`
}

export function capacityFinding(esc: EscData, l2: L2Data | null): Finding | null {
  const { monthly } = esc
  const totalIn = monthly.reduce((n, m) => n + m.escalated, 0)
  const totalOut = monthly.reduce((n, m) => n + m.resolved, 0)
  if (totalIn === 0 && totalOut === 0) return null
  const base = { key: 'capacity' as const, eyebrow: 'Capacity', icon: 'triangle-alert' as const, action: { label: 'Plan L2 capacity', href: OPEN_L2_HREF } }
  const run = gapRun(monthly)
  if (run) {
    const stopped = run.resolved <= run.escalated * 0.2
    return {
      ...base,
      alarm: stopped,
      title: stopped ? 'L2 has almost stopped closing tickets' : 'L2 closes far fewer tickets than it receives',
      text: `From ${monthName(monthly[run.from].month)} to ${monthName(monthly[run.to].month)} ${s(run.escalated, 'ticket')} went to L2 and ${fmtN(run.resolved)} ${run.resolved === 1 ? 'was' : 'were'} resolved.${queuePhrase(l2)}`,
    }
  }
  const q = l2 ? queueChange(l2) : null
  const growing = q != null && q.to > q.from
  return {
    ...base,
    icon: growing ? 'triangle-alert' : 'clock',
    alarm: false,
    title: growing ? `The L2 queue grew from ${fmtN(q.from)} to ${fmtN(q.to)}` : 'L2 keeps pace with escalations',
    text: `${s(totalIn, 'ticket')} went to L2 and L2 resolved ${fmtN(totalOut)} in this period.${growing ? '' : queuePhrase(l2)}`,
  }
}

export function subcontractorFinding(esc: EscData, period: { from: string; to: string }): Finding | null {
  const avg = esc.kpis.escalationRate
  const ranked = esc.bySubcontractor
    .filter(x => x.total >= MIN_TICKETS && x.name !== '(Blank)')
    .sort((a, b) => rateOf(b) - rateOf(a) || b.escalated - a.escalated)
  const top = ranked[0]
  if (!top || avg <= 0) return null
  const ratio = rateOf(top) / avg
  const versus = ratio >= 3 ? `${fmtN(Math.floor(ratio))} times` : ratio >= 2 ? 'more than twice' : ratio > 1.1 ? 'above' : 'close to'
  const next = ranked[1]
  return {
    key: 'subcontractor',
    eyebrow: 'Subcontractor',
    icon: 'users',
    alarm: false,
    title: `${top.name} escalates ${fmtN(Math.round(rateOf(top)))}% of its tickets`,
    text: `${s(top.escalated, 'escalation')}, ${fmtN(Math.round(sharePct(top, esc.bySubcontractor)))}% of all of them, at ${versus} the ${fmtNum(avg)}% average.` +
      (next ? ` ${next.name} follows at ${fmtN(Math.round(rateOf(next)))}%.` : ''),
    action: { label: `Review ${top.name} escalations`, href: subcoHref(top, period) },
  }
}

export function ageingFinding(l2: L2Data): Finding | null {
  const open = openNow(l2)
  if (open === 0) return null
  const old = oldBucket(l2)
  const oldest = l2.age.oldest
  const base = { key: 'ageing' as const, eyebrow: 'Ageing', icon: 'clock' as const, alarm: false }
  if (old.count === 0) {
    return { ...base, title: `No escalation is ${olderThan(l2)}`, text: `The oldest has waited ${s(oldest[0]?.ageDays ?? 0, 'business day')}.`, action: null }
  }
  const n = oldest.length
  const least = oldest[n - 1]?.ageDays ?? 0
  const noJira = oldest.filter(r => !r.jiraUrl).length
  const jira = noJira === n ? (n === 1 ? 'it has no Jira link' : 'none has a Jira link')
    : noJira === 0 ? (n === 1 ? 'it has a Jira link' : 'all have a Jira link')
    : `${fmtN(noJira)} have no Jira link`
  const waited = n === 1
    ? `The oldest has waited ${s(least, 'business day')}, and ${jira}.`
    : `The ${fmtN(n)} oldest have waited at least ${s(least, 'business day')}, and ${jira}.`
  return {
    ...base,
    title: `${s(old.count, 'escalation')} ${old.count === 1 ? 'is' : 'are'} ${olderThan(l2)}`,
    text: `That is ${pct(old.count, open)}% of the open queue. ${waited}`,
    action: { label: n === 1 ? 'Triage the oldest' : `Triage the ${fmtN(n)} oldest`, href: idsHref(oldest.map(r => r.id)) },
  }
}

const TIMES = ['', 'once', 'twice']

export function dataQualityFinding(esc: EscData, l2: L2Data | null): Finding | null {
  const open = l2 ? openNow(l2) : 0
  const notSet = l2?.byReason.find(r => r.label === 'Not set') ?? null
  const missing = notSet?.count ?? 0
  const unknown = l2?.age.unknownSince ?? 0
  const dups = esc.duplicateSubcontractors
  if (missing === 0 && unknown === 0 && dups.length === 0) return null

  const parts: string[] = []
  if (missing > 0 && missing === open) parts.push(`All ${fmtN(open)} show "Not set"`)
  if (unknown > 0) parts.push(`${fmtN(unknown)} ${unknown === 1 ? 'has' : 'have'} no escalation date`)
  for (const d of dups) parts.push(`${d.name} is listed ${TIMES[d.spellings] ?? `${fmtN(d.spellings)} times`}`)
  let text = parts.length ? `${joinNames(parts)}.` : ''
  if (missing > 0 && missing === open) text += ' Nobody can yet say why tickets go to L2.'
  else if (missing > 0) text = `${text} Without a reason, nobody can say why they went to L2.`.trim()

  const title = missing > 0 && missing === open ? 'No open escalation has a reason'
    : missing > 0 ? `${s(missing, 'open escalation')} ${missing === 1 ? 'has' : 'have'} no reason`
    : unknown > 0 ? `${s(unknown, 'open escalation')} ${unknown === 1 ? 'has' : 'have'} no escalation date`
    : dups.length === 1 ? `${dups[0].name} is stored under ${fmtN(dups[0].spellings)} spellings`
    : `${fmtN(dups.length)} subcontractors are stored under several spellings`
  return {
    key: 'dataQuality',
    eyebrow: 'Data quality',
    icon: 'list-checks',
    alarm: false,
    title,
    text,
    action: missing > 0 && notSet ? { label: 'Add the missing reasons', href: idsHref(notSet.ticketIds) } : null,
  }
}

/** The findings in their fixed order (capacity, subcontractor, ageing, data quality); missing ones are left out. */
export function decisionFindings(esc: EscData, l2: L2Data | null, period: { from: string; to: string }): Finding[] {
  return [
    capacityFinding(esc, l2),
    subcontractorFinding(esc, period),
    l2 ? ageingFinding(l2) : null,
    dataQualityFinding(esc, l2),
  ].filter((f): f is Finding => f !== null)
}
