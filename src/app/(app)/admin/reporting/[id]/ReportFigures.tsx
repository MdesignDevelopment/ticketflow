'use client'

import type { ReactNode } from 'react'
import { Accordion, BarChart, Icon, LineChart, Stat, StatusPill, Table, Tag, niceScale, type IconName, type TableColumn } from '@mdesign-solutions/ui'
import { formatChange } from '@/components/dashboard/CompareTile'
import { formatDayMonth } from '@/lib/business-days'
import type { FigureBlockId } from '@/lib/report-blocks'
import type { WeekPoint } from '@/lib/report-figures'
import { reportWeekNumber } from '@/lib/report-frames'
import type { ReportSnapshot } from '@/lib/report-snapshot'

export interface Period { fromDay: string; toDay: string; prevFromDay: string | null; prevToDay: string | null }

/** 'week' when the report covers one week, else 'period': the word the figures use for the report's span. */
export type PeriodNoun = 'week' | 'period'
export const periodNoun = (p: Period): PeriodNoun => (reportWeekNumber(p.fromDay, p.toDay) !== null ? 'week' : 'period')

export const FIGURE_META: Record<FigureBlockId, {
  icon: IconName
  eyebrow: (n: PeriodNoun) => string
  outline: (n: PeriodNoun) => string
  question: (n: PeriodNoun) => string
  description: (n: PeriodNoun, weeks: number) => string
}> = {
  overview: {
    icon: 'clipboard-check',
    eyebrow: () => 'Summary',
    outline: () => 'Summary',
    question: n => `How did the ${n} go?`,
    description: n => `Received, solved, completion rate and average resolution time, compared with ${n === 'week' ? 'the week before' : 'the period before'}.`,
  },
  demand: {
    icon: 'chart-column',
    eyebrow: () => 'Demand',
    outline: () => 'Demand vs solved',
    question: () => 'Are we keeping up with demand?',
    description: (_, w) => `Tickets received and solved per week over the last ${w} weeks.`,
  },
  backlog: {
    icon: 'arrow-up-right',
    eyebrow: () => 'Open work',
    outline: () => 'Open work',
    question: () => 'Is open work growing?',
    description: (_, w) => `Open tickets at the end of each week over the last ${w} weeks.`,
  },
  completionSplit: {
    icon: 'list-checks',
    eyebrow: n => `This ${n}'s tickets`,
    outline: n => `This ${n}'s tickets`,
    question: () => "Why isn't completion higher?",
    description: n => `Where the tickets received this ${n} stand at the end of the ${n}.`,
  },
}

/** What a figure block shows under its eyebrow: the question, a one-sentence answer, an optional key figure, the body. */
export interface FigureView { title: string; lede: ReactNode; aside?: ReactNode; body: ReactNode }

export interface FigureContext {
  figures: ReportSnapshot
  period: Period
  /** The Demand block is in the report too (its table holds the weekly values). */
  hasDemand: boolean
}

const dash = '—'
const ymdDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`)
const dayMonth = (ymd: string) => formatDayMonth(ymdDate(ymd))
const fmt1 = (n: number) => n.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 1 })
const fixed1 = (n: number) => n.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
const weekLabel = (w: WeekPoint) => `${dayMonth(w.week.monday)} – ${dayMonth(w.week.friday)}`
const muted = { color: 'var(--ink-muted)', margin: 0 } as const

const inPeriod = (w: WeekPoint, p: Period) => w.week.friday >= p.fromDay && w.week.monday <= p.toDay

/** Backlog at the end of the report and just before it, for "grew by N" and "vs last week". */
function backlogEnds(weeks: WeekPoint[], period: Period) {
  const lastIdx = weeks.reduce((acc, w, i) => (inPeriod(w, period) ? i : acc), weeks.length - 1)
  const firstIdx = weeks.findIndex(w => inPeriod(w, period))
  const end = weeks[lastIdx]?.backlog.count ?? null
  const beforeWeek = firstIdx > 0 ? weeks[firstIdx - 1] : null
  return { end, endWeek: weeks[lastIdx] ?? null, before: beforeWeek?.backlog.count ?? null, beforeWeek }
}

function Swatch({ index }: { index: number }) {
  return <span aria-hidden style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: `var(--chart-${index + 1})`, flex: 'none' }} />
}

function NoteLine({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <p className="body-sm flex items-start gap-2" style={muted}>
      <Icon name={icon} size={16} aria-hidden style={{ flex: 'none', marginTop: 2 }} />
      <span>{children}</span>
    </p>
  )
}

// ---------------------------------------------------------------- Summary

function overviewView({ figures, period }: FigureContext, noun: PeriodNoun): FigureView {
  const { current, previous, weeks } = figures
  const vs = (text: string) => (noun === 'week' ? `vs ${text} the week before` : `vs ${text} the period before`)
  const ticketsUnit = (n: number) => (n === 1 ? 'ticket' : 'tickets')

  const { end, before } = backlogEnds(weeks, period)
  let backlogText = ''
  if (end !== null && before !== null) {
    const diff = end - before
    backlogText = diff > 0 ? ` Open work grew by ${diff} to ${plural(end, 'ticket')}`
      : diff < 0 ? ` Open work fell by ${-diff} to ${plural(end, 'ticket')}`
      : ` Open work stayed at ${plural(end, 'ticket')}`
    const known = weeks.map(w => w.backlog.count).filter((c): c is number => c !== null)
    if (known.length > 2 && end === Math.max(...known) && known.filter(c => c === end).length === 1) backlogText += `, the highest point in ${weeks.length} weeks`
    else if (known.length > 2 && end === Math.min(...known) && known.filter(c => c === end).length === 1) backlogText += `, the lowest point in ${weeks.length} weeks`
    backlogText += '.'
  }
  const lede = `${plural(current.received.count, 'ticket')} came in and ${current.solved.count.toLocaleString('en')} ${current.solved.count === 1 ? 'was' : 'were'} solved.${backlogText}`

  function delta(cur: number | null, prev: number | null, format: 'count' | 'percent' | 'days', better: 'up' | 'down' | 'neutral') {
    if (cur === null || prev === null) return undefined
    const c = formatChange(cur, prev, format)
    const tone = c.sign === 0 || better === 'neutral' ? 'neutral' : (c.sign > 0) === (better === 'up') ? 'success' : 'danger'
    return { value: c.text, direction: c.sign > 0 ? 'up' as const : c.sign < 0 ? 'down' as const : 'flat' as const, tone: tone as 'success' | 'danger' | 'neutral' }
  }

  const res = current.resolution
  const historyText = figures.historyStart ? figures.historyStart.slice(0, 10) : null
  const caption = [
    res.excluded > 0 && historyText ? `${res.excluded} received before ${historyText} not counted` : null,
    res.outliers > 0 ? `${res.outliers} outlier${res.outliers === 1 ? '' : 's'} left out` : null,
  ].filter(Boolean).join(' · ')
  const prevRes = previous?.resolution.avg ?? null

  return {
    title: FIGURE_META.overview.question(noun),
    lede,
    body: (
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Received" value={current.received.count.toLocaleString('en')} unit={ticketsUnit(current.received.count)}
            delta={delta(current.received.count, previous?.received.count ?? null, 'count', 'neutral')}
            source={previous ? vs(previous.received.count.toLocaleString('en')) : undefined} />
          <Stat label="Solved" value={current.solved.count.toLocaleString('en')} unit={ticketsUnit(current.solved.count)}
            delta={delta(current.solved.count, previous?.solved.count ?? null, 'count', 'up')}
            source={previous ? vs(previous.solved.count.toLocaleString('en')) : undefined} />
          <Stat label="Completion rate" highlight value={current.completionPct === null ? dash : fixed1(current.completionPct)} unit={current.completionPct === null ? undefined : '%'}
            delta={delta(current.completionPct, previous?.completionPct ?? null, 'percent', 'up')}
            source={`Solved ÷ received${previous ? ` · vs ${previous.completionPct == null ? dash : `${fixed1(previous.completionPct)}%`}` : ''}`} />
          <Stat label="Avg resolution time" value={res.avg === null ? dash : fixed1(res.avg)} unit={res.avg === null ? undefined : 'days'}
            delta={delta(res.avg, prevRes, 'days', 'down')}
            source={previous ? vs(prevRes === null ? dash : `${fixed1(prevRes)} days`) : undefined} />
        </div>
        {caption && <p className="caption" style={muted}>{caption}</p>}
      </div>
    ),
  }
}

// ---------------------------------------------------------------- Demand

function demandView({ figures, period }: FigureContext, noun: PeriodNoun): FigureView {
  const { weeks } = figures
  const periodIdx = weeks.flatMap((w, i) => (inPeriod(w, period) ? [i] : []))
  const behind = weeks.map(w => w.received.count > w.solved.count)
  const n = behind.filter(Boolean).length

  let lede: string
  if (n === 0) lede = `Solved kept pace with the tickets received in each of the last ${weeks.length} weeks.`
  else {
    lede = n === weeks.length
      ? `More tickets came in than were solved in each of the last ${weeks.length} weeks`
      : `More tickets came in than were solved in ${n} of the last ${weeks.length} weeks`
    if (noun === 'week' && periodIdx.length === 1 && n < weeks.length) lede += behind[periodIdx[0]] ? ', this week included.' : ', but not this week.'
    else lede += '.'
  }

  const columns: Array<TableColumn<WeekPoint>> = [
    {
      key: 'week', header: 'Week',
      render: w => (
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{weekLabel(w)}</span>
          {w.partial && <span className="caption" style={{ color: 'var(--ink-muted)' }}>so far</span>}
          {inPeriod(w, period) && <Tag size="sm" variant="teal">In this report</Tag>}
        </span>
      ),
    },
    { key: 'received', header: 'Received', align: 'end', mono: true, render: w => w.received.count },
    { key: 'solved', header: 'Solved', align: 'end', mono: true, render: w => w.solved.count },
    { key: 'completion', header: 'Completion', align: 'end', mono: true, render: w => (w.completionPct == null ? dash : `${fmt1(w.completionPct)}%`) },
    { key: 'resolution', header: 'Avg resolution', align: 'end', mono: true, render: w => (w.avgResolution.avg == null ? dash : `${fmt1(w.avgResolution.avg)} days`) },
    { key: 'backlog', header: 'Open at end', align: 'end', mono: true, render: w => w.backlog.count ?? dash },
  ]

  return {
    title: FIGURE_META.demand.question(noun),
    lede,
    body: (
      <div className="flex flex-col gap-3">
        <BarChart
          title="Received and solved per week"
          hideTitle
          dataToggle={false}
          categories={weeks.map(w => dayMonth(w.week.monday))}
          series={[
            { name: 'Received', values: weeks.map(w => w.received.count) },
            { name: 'Solved', values: weeks.map(w => w.solved.count) },
          ]}
          highlight={periodIdx.length === 1 ? periodIdx[0] : undefined}
        />
        <Accordion
          headingLevel={4}
          items={[{
            id: 'weeks',
            title: `Weekly figures (${weeks.length} weeks)`,
            content: <Table caption="Figures per week" columns={columns} rows={weeks} rowKey={w => w.week.id} density="compact" />,
          }]}
        />
      </div>
    ),
  }
}

// ---------------------------------------------------------------- Open work

function backlogView({ figures, period, hasDemand }: FigureContext, noun: PeriodNoun): FigureView {
  const { weeks, historyStart } = figures
  const known = weeks.flatMap((w, i) => (w.backlog.count === null ? [] : [{ i, c: w.backlog.count }]))
  const historyText = historyStart ? historyStart.slice(0, 10) : null
  const title = FIGURE_META.backlog.question(noun)

  if (known.length === 0) {
    return {
      title,
      lede: null,
      body: <NoteLine icon="info">{historyText ? `The status history starts on ${historyText}, ` : 'There is no status history yet, '}so the open work of these weeks can’t be rebuilt.</NoteLine>,
    }
  }

  const first = known[0], last = known[known.length - 1]
  const span = last.i - first.i + 1
  const diff = last.c - first.c
  const pct = first.c > 0 ? Math.round((Math.abs(diff) / first.c) * 100) : null
  const sign = diff > 0 ? '+' : '−'
  const lede = diff > 0
    ? `Yes. The backlog grew from ${first.c} to ${plural(last.c, 'ticket')} over ${span} weeks (${sign}${Math.abs(diff)}${pct === null ? '' : `, ${sign}${pct}%`}).`
    : diff < 0
      ? `No. The backlog fell from ${first.c} to ${plural(last.c, 'ticket')} over ${span} weeks (${sign}${Math.abs(diff)}${pct === null ? '' : `, ${sign}${pct}%`}).`
      : `No. The backlog stayed at ${plural(last.c, 'ticket')} over ${span} weeks.`

  const { end, endWeek, before, beforeWeek } = backlogEnds(weeks, period)
  let aside: ReactNode = null
  if (end !== null) {
    const change = before === null ? null : end - before
    const vsText = noun === 'week' ? 'vs last week' : beforeWeek ? `vs ${dayMonth(beforeWeek.week.friday)}` : ''
    aside = (
      <div className="flex flex-col items-end gap-1 text-right">
        <p className="body-sm" style={muted}>{endWeek?.partial ? 'Open now' : noun === 'week' ? 'Open at end of week' : 'Open at end of period'}</p>
        <p className="data" style={{ margin: 0, font: 'var(--text-figure, 700 40px/44px var(--font-text))', color: 'var(--ink)' }}>{end.toLocaleString('en')}</p>
        {change !== null && (
          <StatusPill tone={change > 0 ? 'danger' : change < 0 ? 'success' : 'neutral'} icon={change > 0 ? 'arrow-up' : change < 0 ? 'arrow-down' : 'minus'}>
            {change === 0 ? `No change ${vsText}` : `${change > 0 ? '+' : '−'}${Math.abs(change)} ${vsText}`}
          </StatusPill>
        )}
      </div>
    )
  }

  const values = known.map(k => k.c)
  const lo = niceScale(Math.min(...values), Math.max(...values)).lo
  const notes = [
    lo > 0 ? `Axis starts at ${lo} to show the trend.` : null,
    hasDemand ? 'Weekly values are in the Demand block, under Weekly figures.' : null,
  ].filter(Boolean).join(' ')

  return {
    title,
    lede,
    aside,
    body: (
      <div className="flex flex-col gap-2">
        <LineChart
          title="Open tickets at the end of each week"
          hideTitle
          dataToggle={!hasDemand}
          area
          zero={false}
          markers="all"
          x={weeks.map(w => ymdDate(w.week.friday))}
          series={[{ name: 'Open tickets', values: weeks.map(w => w.backlog.count) }]}
          formatX={x => formatDayMonth(x as Date)}
        />
        {notes && <p className="caption" style={muted}>{notes}</p>}
        {known.length < weeks.length && (
          <p className="caption" style={muted}>
            {historyText ? `The status history starts on ${historyText}, ` : 'There is no status history yet, '}so the open work of earlier weeks can’t be rebuilt and is left blank.
          </p>
        )}
      </div>
    ),
  }
}

// ---------------------------------------------------------------- This week's tickets

const SPLIT = [
  { key: 'solved', label: 'Solved', open: false, many: '', one: '' },
  { key: 'notStarted', label: 'Not started', open: true, many: 'have not been started', one: 'has not been started' },
  { key: 'inProgress', label: 'In progress', open: true, many: 'are in progress', one: 'is in progress' },
  { key: 'atL2', label: 'At L2', open: true, many: 'are at L2', one: 'is at L2' },
  { key: 'onHold', label: 'On hold', open: true, many: 'are on hold', one: 'is on hold' },
] as const

function splitView({ figures }: FigureContext, noun: PeriodNoun): FigureView {
  const rows = SPLIT.map((s, i) => ({ ...s, colorIndex: i, count: figures.split[s.key].count }))
  const total = rows.reduce((n, r) => n + r.count, 0)
  const open = rows.filter(r => r.open).reduce((n, r) => n + r.count, 0)
  const title = FIGURE_META.completionSplit.question(noun)

  if (total === 0) return { title, lede: null, body: <NoteLine icon="info">No tickets were received this {noun}.</NoteLine> }

  let lede: string
  if (open === 0) lede = `All ${plural(total, 'ticket')} received this ${noun} ${total === 1 ? 'was' : 'were'} solved by the end of the ${noun}.`
  else {
    lede = `${open} of the ${plural(total, 'ticket')} received this ${noun} ${open === 1 ? 'is' : 'are'} still open at the end of the ${noun}.`
    const top = rows.filter(r => r.open).sort((a, b) => b.count - a.count)[0]
    if (open === 1) lede += ` It ${top.one}.`
    else if (top.count * 2 > open) lede += ` Most of them, ${top.count}, ${top.many}.`
    else lede += ` The largest group, ${plural(top.count, 'ticket')}, ${top.count === 1 ? top.one : top.many}.`
  }

  const pct = (n: number) => `${fixed1((n / total) * 100)}%`
  const columns: Array<TableColumn<(typeof rows)[number]>> = [
    { key: 'label', header: `Status at end of ${noun}`, render: r => <span className="inline-flex items-center gap-2"><Swatch index={r.colorIndex} />{r.label}</span> },
    { key: 'count', header: 'Tickets', align: 'end', mono: true },
    { key: 'share', header: 'Share', align: 'end', mono: true, render: r => pct(r.count) },
    { key: 'open', header: 'Open', align: 'end', render: r => (r.open ? 'Yes' : 'No') },
  ]

  return {
    title,
    lede,
    body: (
      <div className="flex flex-col gap-3">
        <div aria-hidden className="flex w-full gap-0.5 overflow-hidden" style={{ height: 24, borderRadius: 'var(--radius-sm)' }}>
          {rows.filter(r => r.count > 0).map(r => (
            <span key={r.key} title={`${r.label}: ${r.count}`} style={{ flexGrow: r.count, flexBasis: 0, background: `var(--chart-${r.colorIndex + 1})` }} />
          ))}
        </div>
        <Table columns={columns} rows={rows} rowKey="key" density="compact" />
      </div>
    ),
  }
}

const VIEWS: Record<FigureBlockId, (ctx: FigureContext, noun: PeriodNoun) => FigureView> = {
  overview: overviewView,
  demand: demandView,
  backlog: backlogView,
  completionSplit: splitView,
}

export function figureView(id: FigureBlockId, ctx: FigureContext): FigureView {
  return VIEWS[id](ctx, periodNoun(ctx.period))
}
