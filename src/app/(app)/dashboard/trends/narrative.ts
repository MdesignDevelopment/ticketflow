/**
 * Everything the Trends view says about the data, derived once: the stat deltas, each section's takeaway, chart
 * subtitles and axis ranges. Pure (no React, no DOM), so the page (TrendsView.tsx) and the PDF export
 * (src/lib/report-pdf/TrendsDocument.tsx) say exactly the same thing.
 */
import { brusselsYmd, formatYmd } from '@/lib/time-frames'
import type { ComparedRate, Compared, TrendsData } from './types'
import {
  backlogTrend, countWord, decisionFindings, monthAxisLabels, monthName, twoPhaseSplit,
} from './findings'
import { OTHER_PARTNERS, countAxis, directionOf, fmtChangePct, fmtN, fmtNum, fmtPct, fmtPts, joinNames, pctChange, type Direction } from './format'

/** The change shown under a key figure (the DS Stat `delta` shape). */
export interface StatDelta {
  value: string
  direction: Direction
  tone: 'success' | 'danger' | 'neutral'
  label: string
}

/** Change in points between two rates, shown only with a comparison period. `good` says which way is good. */
export function ptsDelta(r: ComparedRate, good: 'up' | 'down'): StatDelta | undefined {
  const cur = r.current.pct
  const prev = r.previous?.pct
  if (cur == null || prev == null) return undefined
  const diff = Math.round((cur - prev) * 10) / 10
  const dir = directionOf(diff)
  return { value: fmtPts(diff), direction: dir, tone: dir === 'flat' ? 'neutral' : dir === good ? 'success' : 'danger', label: 'vs previous period' }
}

export function countDelta(c: Compared): StatDelta | undefined {
  const pct = pctChange(c.current, c.previous)
  if (pct == null) return undefined
  return { value: fmtChangePct(pct), direction: directionOf(pct), tone: 'neutral', label: 'vs previous period' }
}

export const unitOf = (pct: number | null) => (pct == null ? undefined : '%')
export const valueOf = (pct: number | null) => (pct == null ? '—' : fmtNum(pct))
export const days = (n: number) => `${fmtNum(n)} ${n === 1 ? 'day' : 'days'}`
export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmtN(Math.abs(n))}`

export function trendsNarrative(data: TrendsData) {
  const { promise: p, demand: d, sources: s, avoidable: a } = data
  const within = p.withinPromise.current.pct
  const today = brusselsYmd(new Date(data.generatedAt))
  const findings = decisionFindings(data)
  const backlog = backlogTrend(d)

  // ─── Headline numbers ───
  const typicalFix = p.medianDays.current === 0 ? 'same day' : days(p.medianDays.current)
  const backlogDelta: StatDelta | undefined = backlog && backlog.to !== backlog.from
    ? {
        value: `${backlog.to > backlog.from ? '+' : '−'}${fmtN(Math.abs(backlog.to - backlog.from))}`,
        direction: backlog.to > backlog.from ? 'up' : 'down',
        tone: backlog.to > backlog.from ? 'danger' : 'success',
        label: `since ${monthName(backlog.firstMonth)}`,
      }
    : undefined

  // ─── Service promise ───
  const promiseMonths = p.monthly
  const promiseValues = promiseMonths.map(m => m.withinPromisePct)
  const under90 = promiseMonths.filter(m => !m.partial && m.withinPromisePct != null && m.withinPromisePct < 90)
  const lowest = Math.min(...promiseValues.filter((v): v is number => v != null), within ?? 100)
  const yMin = Math.min(80, Math.floor((lowest - 1) / 5) * 5)
  const worstCategory = p.byCategory
    .filter(c => c.resolved > 0 && c.withinPromisePct != null)
    .sort((x, y) => (x.withinPromisePct as number) - (y.withinPromisePct as number))[0]
  const causes: string[] = []
  if (p.l2MedianDays != null && p.l2MedianDays > p.promiseDays) causes.push('escalations')
  if (worstCategory && within != null && (worstCategory.withinPromisePct as number) < within - 10) causes.push('slow categories')
  const promiseTakeaway = within == null
    ? 'No tickets were resolved in this period.'
    : `${fmtPct(within)} resolved within ${p.promiseDays} business days.` +
      (causes.length && p.medianDays.current <= p.promiseDays ? ` Misses come from ${joinNames(causes)}, not from L1 speed.` : '')
  const under90Text = under90.length === 0
    ? 'No month fell under 90%.'
    : `${countWord(under90.length)} ${under90.length === 1 ? 'month' : 'months'} fell under 90%: ${joinNames(under90.map(m => monthName(m.month)))}.`
  const partialMonth = d.monthly.find(m => m.partial)
  const partialName = partialMonth ? monthName(partialMonth.month) : null
  const promiseAria = within == null
    ? 'No resolved tickets in this period'
    : `Share of tickets resolved within promise per month, average ${fmtPct(within)}. ${under90Text}`
  const l2Late = p.l2MedianDays != null && p.l2MedianDays > p.promiseDays

  // ─── Demand and backlog ───
  const gap = d.received.current - d.resolved.current
  const product = s.issueTypes.filter(t => t.count > 0)
  const productTotal = product.reduce((n, t) => n + t.count, 0)
  const productSplit = product.length
    ? ` Product split: ${product.map(t => `${t.label} ${fmtN(t.count)} (${fmtNum(Math.round((t.count / productTotal) * 100))}%)`).join(', ')}.`
    : ''
  const demandTakeaway = d.received.current === 0
    ? 'No tickets were received in this period.'
    : `${fmtN(d.received.current)} received, ${fmtN(d.resolved.current)} resolved: ` +
      (gap > 0
        ? `the ${fmtN(gap)}-ticket gap went into the backlog.`
        : gap < 0 ? `the team cleared ${fmtN(-gap)} more than came in.` : 'the team kept up with intake.') +
      productSplit

  const monthLabels = monthAxisLabels(d.monthly)
  const underMonths = d.monthly.filter(m => m.resolved < m.received).length
  const resolvedSub = underMonths === d.monthly.length
    ? 'Resolved sits under received every month.'
    : underMonths >= d.monthly.length - 2 && underMonths > 0
      ? 'Resolved sits under received almost every month.'
      : underMonths > d.monthly.length / 2
        ? 'Resolved sits under received in most months.'
        : 'Resolved keeps up with received in most months.'
  const rrAxis = countAxis(Math.max(1, ...d.monthly.flatMap(m => [m.received, m.resolved])))

  const opens = d.monthly.map(m => m.openAtEnd)
  const firstOpen = opens[0] ?? 0
  const lastOpen = opens[opens.length - 1] ?? 0
  const firstMonthName = d.monthly[0] ? monthName(d.monthly[0].month) : ''
  // Months in which the backlog did not grow; "flattened" when it stayed level in all of them.
  const held = d.monthly.map((m, i) => ({ m, i })).filter(({ i }) => i > 0 && opens[i] <= opens[i - 1])
  const heldMonths = held.map(h => h.m)
  const allFlat = held.every(({ i }) => opens[i] === opens[i - 1])
  let openSub = `Steady since ${firstMonthName}.`
  if (firstOpen > 0 && lastOpen >= firstOpen * 1.5) openSub = `Up ${fmtNum(Math.round((lastOpen / firstOpen) * 10) / 10)} times since ${firstMonthName}.`
  else if (lastOpen > firstOpen) openSub = `Up ${fmtNum(pctChange(lastOpen, firstOpen) ?? 0)}% since ${firstMonthName}.`
  else if (lastOpen < firstOpen) openSub = `Down ${fmtNum(Math.abs(pctChange(lastOpen, firstOpen) ?? 0))}% since ${firstMonthName}.`
  if (d.monthly.length > 1 && lastOpen > firstOpen) {
    openSub += heldMonths.length === 0
      ? ' It rose every month.'
      : heldMonths.length <= 3
        ? ` It ${allFlat ? 'flattened' : 'held or fell'} only in ${joinNames(heldMonths.map(m => monthName(m.month)))}.`
        : ` It held or fell in ${countWord(heldMonths.length).toLowerCase()} months.`
  }
  const openScale = Math.max(1, ...opens) / 0.9

  // ─── Who and what drives demand ───
  const named = s.partners.filter(x => x.partner !== OTHER_PARTNERS)
  const top3 = named.slice(0, 3)
  const topTopic = s.topics.find(t => t.topic !== 'No topic')
  const sourcesTakeaway = top3.length === 0
    ? 'No tickets were received in this period.'
    : `${joinNames(top3.map(x => x.partner))} ${top3.length === 1 ? 'sends' : 'send'} ${fmtNum(Math.round(top3.reduce((n, x) => n + x.sharePct, 0)))}% of all tickets.` +
      (topTopic ? ` ${topTopic.topic} is the top topic.` : '')

  // ─── Avoidable demand ───
  const av = a.avoidable.current
  const avoidTakeaway = av.of === 0
    ? 'No tickets were received in this period.'
    : `${fmtN(av.count)} ${av.count === 1 ? 'ticket' : 'tickets'} (${fmtPct(av.pct)}) asked for an answer that was already in the docs. Users did not find it.`
  const docsTotal = a.docsToWrite + a.docsWritten
  const docsNote = a.docsToWrite > 0
    ? `Promote the pages that exist first; write the ${fmtN(a.docsToWrite)} missing ${a.docsToWrite === 1 ? 'page' : 'pages'} next.`
    : 'Promote the pages that exist: no page is missing.'
  const split = twoPhaseSplit(a.monthly)
  const avoidValues = a.monthly.map(m => m.avoidablePct)
  const avoidMax = Math.max(1, ...avoidValues.filter((v): v is number => v != null))
  const avoidSub = split
    ? `${split.after < split.before ? 'Fell' : 'Rose'} from about ${fmtN(Math.round(split.before))}% a month (${split.beforeLabel}) to about ${fmtN(Math.round(split.after))}% (${split.afterLabel}). Find out what changed in ${monthName(split.changeMonth)} and ${split.after < split.before ? 'keep it' : 'undo it'}.`
    : `About ${fmtN(Math.round(av.pct ?? 0))}% of each month's tickets, with no clear shift.`
  const avoidBrackets = split
    ? [
        { label: `${split.beforeLabel}: about ${fmtN(Math.round(split.before))}%`, span: split.at },
        { label: `${split.afterLabel}: about ${fmtN(Math.round(split.after))}%`, span: a.monthly.length - split.at },
      ]
    : undefined

  const star = partialName ? ` * ${partialName} in progress.` : ''
  /** "Open now, 21 Dec" note under the open-tickets chart. */
  const openNowNote = partialName ? `* ${partialName}: open now, ${formatYmd(today).replace(/ \d{4}$/, '')}.` : null

  return {
    within, today, findings, backlog, typicalFix, backlogDelta,
    promiseMonths, promiseValues, under90Text, yMin, promiseTakeaway, promiseAria, l2Late,
    partialMonth, partialName, star, openNowNote,
    demandTakeaway, monthLabels, resolvedSub, rrAxis, opens, firstOpen, lastOpen, openSub, openScale,
    sourcesTakeaway,
    av, avoidTakeaway, docsTotal, docsNote, split, avoidValues, avoidMax, avoidSub, avoidBrackets,
  }
}

export type TrendsNarrative = ReturnType<typeof trendsNarrative>
