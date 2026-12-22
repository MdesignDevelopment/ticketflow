/**
 * Custom charts: a measure split by one ticket field, over the report's period. Pure and client-safe: the config
 * model and its validation are shared by the editor, the API and the PDF; `computeChart` runs on the server with the
 * same ticket population and rules as the report's standard figures (see report-figures.ts).
 */
import { backlogAt, eventDay, periodFigures, type FigureTicket } from '@/lib/report-figures'
import { brusselsEndOfDay, type Week } from '@/lib/be-calendar'
import { statusAtInstant } from '@/lib/status-history'

export const CHART_MEASURES = ['received', 'solved', 'completion', 'resolution', 'openAtEnd', 'escalated', 'reopened'] as const
export type ChartMeasure = (typeof CHART_MEASURES)[number]

export const CHART_MEASURE_INFO: Record<ChartMeasure, { label: string; unit: 'tickets' | '%' | 'days'; count: boolean; hint: string }> = {
  received: { label: 'Tickets received', unit: 'tickets', count: true, hint: 'Tickets that arrived in the period.' },
  solved: { label: 'Tickets solved', unit: 'tickets', count: true, hint: 'Tickets marked solved in the period, whenever they were received.' },
  completion: { label: 'Completion rate', unit: '%', count: false, hint: 'Solved ÷ received in the period.' },
  resolution: { label: 'Avg resolution time', unit: 'days', count: false, hint: 'Business days from received to solved, without time on hold or at L2.' },
  openAtEnd: { label: 'Open at end of period', unit: 'tickets', count: true, hint: 'Tickets still open when the period ended.' },
  escalated: { label: 'Escalated to L2', unit: 'tickets', count: true, hint: 'Tickets received in the period that went to L2.' },
  reopened: { label: 'Reopened', unit: 'tickets', count: true, hint: 'Tickets received in the period that were reopened.' },
}

/** Ticket fields a chart can split or filter by (week only splits). */
export const CHART_FIELDS = [
  'designPartner', 'subcontractor', 'popZone', 'issueTopic', 'engineer', 'urgency', 'issueType', 'category', 'status',
  'escalationReason',
] as const
export type ChartField = (typeof CHART_FIELDS)[number]
export const CHART_SPLITS = ['week', ...CHART_FIELDS] as const
export type ChartSplit = (typeof CHART_SPLITS)[number]

export const CHART_SPLIT_LABEL: Record<ChartSplit, string> = {
  week: 'Week',
  designPartner: 'Design partner',
  subcontractor: 'Subcontractor',
  popZone: 'Pop zone',
  issueTopic: 'Topic',
  engineer: 'Engineer',
  urgency: 'Urgency',
  issueType: 'Issue type',
  category: 'Category',
  status: 'Status at end of period',
  escalationReason: 'Escalation reason',
}

export const CHART_TYPES = ['bar', 'stacked', 'line', 'area', 'donut', 'radar', 'radial'] as const
export type ChartType = (typeof CHART_TYPES)[number]

export const CHART_TYPE_INFO: Record<ChartType, { label: string; hint: string }> = {
  bar: { label: 'Bars', hint: 'One bar per category.' },
  stacked: { label: 'Stacked bars', hint: 'Each bar split into its parts, with a legend.' },
  line: { label: 'Line', hint: 'Change over the weeks. Split it to compare lines and show or hide each one.' },
  area: { label: 'Area', hint: 'Change over the weeks, filled under the line.' },
  donut: { label: 'Donut', hint: 'Parts of the total, with the total in the middle. Up to 5 parts.' },
  radar: { label: 'Radar', hint: 'Compares 3 to 12 categories on one web of lines.' },
  radial: { label: 'Radial', hint: 'One labelled ring per category. Up to 5, plus Other.' },
}

/** Most series a chart draws; the rest fold into "Other". */
export const MAX_SERIES = 5
/** Types that can split each category (or week) into series. */
export const SERIES_TYPES: readonly ChartType[] = ['stacked', 'line', 'area', 'radar']
/** Stacked bars need series; the others can do without. */
export const seriesRequired = (t: ChartType) => t === 'stacked'
const DEFAULT_SERIES: ChartField[] = ['urgency', 'issueType', 'category', 'status']

export interface ChartFilter { field: ChartField; values: string[] }

export interface ChartConfig {
  measure: ChartMeasure
  split: ChartSplit
  type: ChartType
  /** Every filter must match (AND); a ticket matches a filter when its value is one of `values` (OR). */
  filters: ChartFilter[]
  /** Categories shown before the rest fold into "Other" (not for weeks). */
  top: number
  /** Splits each category or week into series (stacked bars, lines, areas, radar); null for one series. */
  series: ChartField | null
}

export const DEFAULT_CHART: ChartConfig = { measure: 'received', split: 'designPartner', type: 'bar', filters: [], top: 10, series: null }
export const TOP_CHOICES = [5, 10, 15, 20] as const
const MAX_FILTER_VALUES = 100
const MAX_VALUE_LEN = 200

/**
 * The chart types that make sense for a measure and split: lines and areas need weeks; donuts and stacks need counts
 * (an average or a rate can't be added up); radar and radial compare categories.
 */
export function allowedTypes(measure: ChartMeasure, split: ChartSplit): ChartType[] {
  const count = CHART_MEASURE_INFO[measure].count
  if (split === 'week') return count ? ['bar', 'stacked', 'line', 'area'] : ['bar', 'line', 'area']
  return count ? ['bar', 'stacked', 'donut', 'radar', 'radial'] : ['bar', 'radar', 'radial']
}

/** How many categories a type shows at most (weeks aside). */
export function maxCategories(type: ChartType, top: number): number {
  // Donut and radial colour each category; the DS palette has 5 colours before "Other" goes grey.
  if (type === 'donut' || type === 'radial') return Math.min(top, 5)
  if (type === 'radar') return Math.min(top, 12)
  return top
}

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)

/** A usable config from untrusted JSON; null when it isn't an object. Bad parts fall back to defaults. */
export function sanitizeChartConfig(v: unknown): ChartConfig | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const measure = isOneOf(CHART_MEASURES, o.measure) ? o.measure : DEFAULT_CHART.measure
  const split = isOneOf(CHART_SPLITS, o.split) ? o.split : DEFAULT_CHART.split
  const type = isOneOf(CHART_TYPES, o.type) ? o.type : DEFAULT_CHART.type
  const top = TOP_CHOICES.includes(o.top as (typeof TOP_CHOICES)[number]) ? (o.top as number) : DEFAULT_CHART.top
  const series = isOneOf(CHART_FIELDS, o.series) ? o.series : null
  const seen = new Set<ChartField>()
  const filters: ChartFilter[] = []
  for (const f of Array.isArray(o.filters) ? o.filters : []) {
    if (typeof f !== 'object' || f === null) continue
    const { field, values } = f as Record<string, unknown>
    if (!isOneOf(CHART_FIELDS, field) || seen.has(field) || !Array.isArray(values)) continue
    const clean = [...new Set(values.filter((x): x is string => typeof x === 'string').map(x => x.slice(0, MAX_VALUE_LEN)))].slice(0, MAX_FILTER_VALUES)
    if (!clean.length) continue
    seen.add(field)
    filters.push({ field, values: clean })
  }
  return fitChartConfig({ measure, split, type, filters, top, series })
}

/**
 * The same config made consistent: a chart type that fits the measure and split, and a series only for the types that
 * draw one (stacked bars always get one), never the same field as the split. Filters are left as they are.
 */
export function fitChartConfig(c: ChartConfig): ChartConfig {
  const allowed = allowedTypes(c.measure, c.split)
  const type = allowed.includes(c.type) ? c.type : allowed[0]
  let series = c.series && c.series !== c.split && SERIES_TYPES.includes(type) ? c.series : null
  if (!series && seriesRequired(type)) series = DEFAULT_SERIES.find(f => f !== c.split)!
  return { ...c, type, series }
}

/** "Tickets received by design partner", "Avg resolution time per week". */
export function defaultChartTitle(c: ChartConfig): string {
  const m = CHART_MEASURE_INFO[c.measure].label
  const base = c.split === 'week' ? `${m} per week` : `${m} by ${CHART_SPLIT_LABEL[c.split].toLowerCase()}`
  return c.series ? `${base} and ${CHART_SPLIT_LABEL[c.series].toLowerCase()}` : base
}

// ---------------------------------------------------------------- calculation

/** A report ticket with the fields charts split and filter by (current values; status is read at the cut-off). */
export interface ChartTicket extends FigureTicket {
  attrs: Record<Exclude<ChartField, 'status'>, string | null>
}

/** The value the chart shows for a missing field. */
export const NONE_KEY = ''
/** Not a NUL-prefixed key: the result is frozen into a JSONB column, and Postgres rejects \u0000 there. */
export const OTHER_KEY = '__other__'

export interface ChartResult {
  /** Category keys (field values, a week's Friday, NONE_KEY or OTHER_KEY), in display order. */
  keys: string[]
  /** Display labels, aligned with `keys`. */
  labels: string[]
  /** The measure per category, over all its tickets (series together). */
  values: Array<number | null>
  /** With a series split: the series (largest first, then Other) and `matrix[s][i]`, series s in category i. */
  series?: Array<{ key: string; label: string }>
  matrix?: Array<Array<number | null>>
  /** Week split only: which weeks lie in the report period. */
  inPeriod?: boolean[]
  /** The measure over every matching ticket of the period (counts: the sum of all categories). */
  overall: number | null
  generatedAt: string
}

export interface ChartPeriod { from: string; to: string }

const ESCALATED = 'ESCALATED_TO_L2'
const REOPENED = 'REOPENED'
const everWas = (t: ChartTicket, status: string) => t.status === status || t.statusRows.some(r => r.newValue === status)
const inRange = (day: string, r: ChartPeriod) => day >= r.from && day <= r.to

/** End of the period, or now when the period is still running. */
function cutoffOf(range: ChartPeriod, now: Date): Date {
  const end = brusselsEndOfDay(range.to)
  return end.getTime() < now.getTime() ? end : now
}

function measureOf(measure: ChartMeasure, tickets: ChartTicket[], range: ChartPeriod, historyStart: Date, now: Date): number | null {
  switch (measure) {
    case 'received': return periodFigures(tickets, range, historyStart, now).received.count
    case 'solved': return periodFigures(tickets, range, historyStart, now).solved.count
    case 'completion': return periodFigures(tickets, range, historyStart, now).completionPct
    case 'resolution': return periodFigures(tickets, range, historyStart, now).resolution.avg
    case 'openAtEnd': return backlogAt(tickets, cutoffOf(range, now), historyStart).count
    case 'escalated': return tickets.filter(t => inRange(eventDay(t.receivedAt), range) && everWas(t, ESCALATED)).length
    case 'reopened': return tickets.filter(t => inRange(eventDay(t.receivedAt), range) && everWas(t, REOPENED)).length
  }
}

function fieldValue(t: ChartTicket, field: ChartField, cutoff: Date): string {
  if (field === 'status') return statusAtInstant(t.receivedAt, null, t.status, t.statusRows, cutoff) ?? t.status
  return t.attrs[field] ?? NONE_KEY
}

/**
 * The chart's categories and values. `weeks` are the report's chart weeks (used when splitting by week);
 * `label` turns a field value into words.
 */
function groupBy(tickets: ChartTicket[], keyOf: (t: ChartTicket) => string): Map<string, ChartTicket[]> {
  const groups = new Map<string, ChartTicket[]>()
  for (const t of tickets) {
    const k = keyOf(t)
    const g = groups.get(k)
    if (g) g.push(t)
    else groups.set(k, [t])
  }
  return groups
}

interface Category { key: string; label: string; list: ChartTicket[]; range: ChartPeriod }

/**
 * The chart's categories (weeks, or field values largest first with the rest as "Other"), the value of each, and with
 * a series split the value of each series in each category. `weeks` are the report's chart weeks; `label` turns a
 * field value into words.
 */
export function computeChart(
  config: ChartConfig,
  tickets: ChartTicket[],
  opts: { period: ChartPeriod; weeks: Week[]; historyStart: Date; now: Date; label: (field: ChartField, key: string) => string; weekLabel: (w: Week) => string },
): ChartResult {
  const { period, weeks, historyStart, now } = opts
  const cutoff = cutoffOf(period, now)
  const measure = (list: ChartTicket[], range: ChartPeriod) => measureOf(config.measure, list, range, historyStart, now)
  const isCount = CHART_MEASURE_INFO[config.measure].count
  // A count of zero, or an average with nothing to average, says nothing about that group.
  const meaningful = (v: number | null) => v !== null && (!isCount || v > 0)
  const ranked = (groups: Map<string, ChartTicket[]>, field: ChartField, range: ChartPeriod) =>
    [...groups].map(([key, list]) => ({ key, list, value: measure(list, range) }))
      .filter(r => meaningful(r.value))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0) || opts.label(field, a.key).localeCompare(opts.label(field, b.key)))

  const matching = tickets.filter(t => config.filters.every(f => f.values.includes(fieldValue(t, f.field, cutoff))))
  const overall = measure(matching, period)

  let cats: Category[]
  let inPeriod: boolean[] | undefined
  if (config.split === 'week') {
    cats = weeks.map(w => ({ key: w.friday, label: opts.weekLabel(w), list: matching, range: { from: w.monday, to: w.friday } }))
    inPeriod = weeks.map(w => w.friday >= period.from && w.monday <= period.to)
  } else {
    const field = config.split
    const rows = ranked(groupBy(matching, t => fieldValue(t, field, cutoff)), field, period)
    const limit = maxCategories(config.type, config.top)
    const rest = rows.slice(limit)
    cats = rows.slice(0, limit).map(r => ({ key: r.key, label: opts.label(field, r.key), list: r.list, range: period }))
    if (rest.length) cats.push({ key: OTHER_KEY, label: `Other (${rest.length})`, list: rest.flatMap(r => r.list), range: period })
  }

  const result: ChartResult = {
    keys: cats.map(c => c.key),
    labels: cats.map(c => c.label),
    values: cats.map(c => measure(c.list, c.range)),
    ...(inPeriod ? { inPeriod } : {}),
    overall,
    generatedAt: now.toISOString(),
  }

  if (config.series) {
    const sField = config.series
    const keyOf = (t: ChartTicket) => fieldValue(t, sField, cutoff)
    // Rank the series over everything the chart shows (all its weeks), so a series isn't dropped for being quiet this week.
    const span = config.split === 'week' && weeks.length ? { from: weeks[0].monday, to: weeks[weeks.length - 1].friday } : period
    const rows = ranked(groupBy(matching, keyOf), sField, span)
    const shown = rows.slice(0, MAX_SERIES).map(r => r.key)
    const restKeys = new Set(rows.slice(MAX_SERIES).map(r => r.key))
    const series = shown.map(key => ({ key, label: opts.label(sField, key) }))
    if (restKeys.size) series.push({ key: OTHER_KEY, label: `Other (${restKeys.size})` })
    result.series = series
    result.matrix = series.map(s => cats.map(c => {
      const part = c.list.filter(t => (s.key === OTHER_KEY ? restKeys.has(keyOf(t)) : keyOf(t) === s.key))
      return measure(part, c.range)
    }))
  }
  return result
}

/** True when the chart has nothing to show (no category with a value). */
export const isChartEmpty = (r: ChartResult) => !r.values.some(v => v !== null && v !== 0)

// ---------------------------------------------------------------- words

export function formatChartValue(measure: ChartMeasure, v: number | null): string {
  if (v === null) return '—'
  const unit = CHART_MEASURE_INFO[measure].unit
  // Counts are whole numbers; an axis tick between them (2.5) keeps its decimal rather than reading as 3.
  if (unit === 'tickets') return v.toLocaleString('en', { maximumFractionDigits: 1 })
  // Figures have one decimal; axis ticks can fall between them (1.25), so allow a second one.
  const n = v.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
  return unit === '%' ? `${n}%` : `${n} days`
}

/** One sentence that answers the chart: the top category and its share, or the trend over the weeks. */
export function chartSummary(config: ChartConfig, r: ChartResult): string | null {
  const known = r.values.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== null)
  if (!known.length) return null
  const info = CHART_MEASURE_INFO[config.measure]
  const fmt = (v: number) => formatChartValue(config.measure, v)
  if (config.split === 'week') {
    const first = known[0], last = known[known.length - 1]
    if (first.i === last.i) return `${r.labels[last.i]}: ${fmt(last.v)}.`
    const verb = last.v > first.v ? 'rose' : last.v < first.v ? 'fell' : 'stayed'
    return verb === 'stayed'
      ? `${info.label} stayed at ${fmt(last.v)} from ${r.labels[first.i]} to ${r.labels[last.i]}.`
      : `${info.label} ${verb} from ${fmt(first.v)} to ${fmt(last.v)} between ${r.labels[first.i]} and ${r.labels[last.i]}.`
  }
  const best = known.find(x => r.keys[x.i] !== OTHER_KEY)
  if (!best) return null
  const name = r.labels[best.i]
  if (info.count && r.overall) {
    const share = Math.round((best.v / r.overall) * 100)
    return `${name} has the most: ${fmt(best.v)} of ${fmt(r.overall)} (${share}%).`
  }
  return `${name} is highest at ${fmt(best.v)}${r.overall === null ? '' : `, against ${fmt(r.overall)} overall`}.`
}
