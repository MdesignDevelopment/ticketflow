import React, { type ReactNode } from 'react'
import { Document, Page, Text, View } from '@react-pdf/renderer'
import { formatNumericDate, formatNumericDateTime } from '@/lib/business-days'
import { formatRangeText } from '@/lib/report-frames'
import type { WeekPoint } from '@/lib/report-figures'
import type { ReportSnapshot } from '@/lib/report-snapshot'
import type { FigureBlockId, ReportBlock } from '@/lib/report-blocks'
import { CHART_MEASURE_INFO, chartSummary, defaultChartTitle, formatChartValue, isChartEmpty, type ChartResult } from '@/lib/custom-chart'
import { chartFilterText } from '@/lib/custom-chart-labels'
import { isFigureEmpty } from '@/lib/report-figure-state'
import {
  BacklogChart, ColumnChart, DemandChart, HBarChart, MultiLineChart, RadarPdfChart, RadialPdfChart, SeriesLegend,
  StackedBar, StackedColumnChart, StackedHBarChart, Swatch, seriesColor,
} from './Charts'
import { buildTile, dayMonth, fmt1, formatValue, weekLabel } from './format'
import { CARD_PAD, Card, Mark, PageFooter, Table, Tile, s } from './primitives'
import { parseReportHtml, type Block } from './html-nodes'
import { Blocks, type ImageMap } from './RichText'
import { C, CONTENT_WIDTH, FONT, pdfText } from './theme'

export interface ReportPdfData {
  title: string
  fromDay: string
  toDay: string
  prevFromDay: string | null
  prevToDay: string | null
  status: 'DRAFT' | 'FINAL'
  authorName: string
  /** When a final report was frozen (falls back to the snapshot's own timestamp). */
  frozenAt: Date | null
  generatedAt: Date
  figures: ReportSnapshot | null
  blocks: ReportBlock[]
  images: ImageMap
  definitions: { title: string; text: string }[]
}

const INNER = CONTENT_WIDTH - CARD_PAD * 2 - 2

// ---------------------------------------------------------------- header

function StatusBadge({ data }: { data: ReportPdfData }) {
  const final = data.status === 'FINAL'
  const date = data.frozenAt ?? (data.figures?.generatedAt ? new Date(data.figures.generatedAt) : null)
  const text = final ? `Final — figures frozen on ${date ? formatNumericDate(date) : 'finalisation'}` : 'DRAFT — figures are recalculated'
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: final ? C.yesSubtle : C.partlySubtle, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 9 }}>
      <Text style={{ fontFamily: FONT.bold, fontSize: 8.5, color: final ? C.yes : C.partly }}>{text}</Text>
    </View>
  )
}

function Header({ data }: { data: ReportPdfData }) {
  const compared = data.prevFromDay && data.prevToDay ? `compared with ${formatRangeText(data.prevFromDay, data.prevToDay)}` : null
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        <Mark />
        <Text style={{ fontFamily: FONT.bold, fontSize: 9, color: C.brandStrong, letterSpacing: 1, textTransform: 'uppercase', marginLeft: 9 }}>LLD Support {'—'} Report</Text>
      </View>
      <Text style={{ fontFamily: FONT.bold, fontSize: 22, lineHeight: 1.2, color: C.ink }}>{pdfText(data.title)}</Text>
      <Text style={{ fontFamily: FONT.regular, fontSize: 11, color: C.ink, marginTop: 5 }}>
        {formatRangeText(data.fromDay, data.toDay)}
        {compared ? <Text style={{ color: C.inkMuted }}>{`  (${compared})`}</Text> : null}
      </Text>
      <View style={{ marginTop: 8 }}><StatusBadge data={data} /></View>
      <Text style={{ ...s.muted, marginTop: 6 }}>
        {`By ${pdfText(data.authorName)}  ·  Generated ${formatNumericDateTime(data.generatedAt)} (Brussels)`}
      </Text>
      <View style={{ height: 2, backgroundColor: C.tileTeal, marginTop: 10, borderRadius: 1 }} />
    </View>
  )
}

const dash = '—'
type SectionProps = { data: ReportPdfData; figures: ReportSnapshot; title?: string }
const previousLabelOf = (data: ReportPdfData) => (data.prevFromDay && data.prevToDay ? formatRangeText(data.prevFromDay, data.prevToDay) : 'Previous')

// ---------------------------------------------------------------- figure sections (one per FigureBlockId)

function OverviewCard({ data, figures, title }: SectionProps) {
  const { current, previous } = figures
  const previousLabel = previousLabelOf(data)
  const res = current.resolution
  const historyText = figures.historyStart ? formatNumericDate(new Date(figures.historyStart)) : null
  const caption = [
    res.excluded > 0 && historyText ? `${res.excluded} received before ${historyText} not counted` : null,
    res.outliers > 0 ? `${res.outliers} outlier${res.outliers === 1 ? '' : 's'} left out` : null,
  ].filter(Boolean).join(' · ')
  return (
    <Card title={title ?? 'How did the period go?'}>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Tile tile={buildTile('Received', 'count', 'neutral', current.received.count, previous?.received.count ?? null, previousLabel)} />
        </View>
        <View style={{ width: 8 }} />
        <Tile tile={buildTile('Solved', 'count', 'up', current.solved.count, previous?.solved.count ?? null, previousLabel)} />
        <View style={{ width: 8 }} />
        <Tile tile={buildTile('Completion rate', 'percent', 'up', current.completionPct, previous?.completionPct ?? null, previousLabel)} />
        <View style={{ width: 8 }} />
        <Tile tile={buildTile('Average resolution time', 'days', 'down', res.avg, previous?.resolution.avg ?? null, previousLabel)} note={caption || undefined} />
      </View>
    </Card>
  )
}

function DemandCard({ data, figures, title }: SectionProps) {
  const { weeks } = figures
  const inPeriod = weeks.map(w => w.week.friday >= data.fromDay && w.week.monday <= data.toDay)
  const labels = weeks.map(w => dayMonth(w.week.monday))

  const weekRows = weeks.map((w: WeekPoint, i) => [
    <Text key="w" style={{ fontSize: 8.5, fontFamily: FONT.regular, color: C.ink }}>
      {weekLabel(w)}
      {w.partial ? <Text style={s.caption}>{'  so far'}</Text> : null}
      {inPeriod[i] ? <Text style={{ fontFamily: FONT.bold, fontSize: 7, color: C.brandStrong }}>{'  In this report'}</Text> : null}
    </Text>,
    String(w.received.count),
    String(w.solved.count),
    w.completionPct == null ? dash : `${fmt1(w.completionPct)}%`,
    w.avgResolution.avg == null ? dash : `${formatValue(w.avgResolution.avg, 'days')} days`,
    w.backlog.count == null ? dash : String(w.backlog.count),
  ])

  return (
    <Card title={title ?? 'Are we keeping up with demand?'} description="The weeks of this report are shaded.">
      <View style={{ flexDirection: 'row', marginBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}><Swatch color={C.chart[0]} /><Text style={{ ...s.caption, marginLeft: 4 }}>Received</Text></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}><Swatch color={C.chart[1]} /><Text style={{ ...s.caption, marginLeft: 4 }}>Solved</Text></View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Swatch color={C.surface200} /><Text style={{ ...s.caption, marginLeft: 4 }}>This report</Text></View>
      </View>
      <View wrap={false}>
        <DemandChart width={INNER} data={{ labels, received: weeks.map(w => w.received.count), solved: weeks.map(w => w.solved.count), inPeriod }} />
      </View>
      <View style={{ marginTop: 10 }}>
        <Table
          cols={[{ header: 'Week', flex: 3.4 }, { header: 'Received', flex: 1, align: 'right' }, { header: 'Solved', flex: 1, align: 'right' }, { header: 'Completion', flex: 1.2, align: 'right' }, { header: 'Avg resolution', flex: 1.5, align: 'right' }, { header: 'Backlog', flex: 1, align: 'right' }]}
          rows={weekRows}
        />
      </View>
    </Card>
  )
}

function BacklogCard({ data, figures, title }: SectionProps) {
  const { weeks, historyStart } = figures
  const inPeriod = weeks.map(w => w.week.friday >= data.fromDay && w.week.monday <= data.toDay)
  const hasGaps = weeks.some(w => w.backlog.count === null)
  const historyText = historyStart ? formatNumericDate(new Date(historyStart)) : null
  return (
    <Card title={title ?? 'Is open work growing?'} description="Open backlog at each Friday cut-off.">
      <View wrap={false}>
        <BacklogChart width={INNER} data={{ labels: weeks.map(w => dayMonth(w.week.friday)), values: weeks.map(w => w.backlog.count), inPeriod }} />
      </View>
      {hasGaps ? (
        <Text style={{ ...s.caption, marginTop: 4 }}>
          {`${historyText ? `The status history starts on ${historyText}, ` : 'There is no status history yet, '}so the backlog of earlier weeks can't be rebuilt and is left blank.`}
        </Text>
      ) : null}
    </Card>
  )
}

function CompletionSplitCard({ figures, title }: SectionProps) {
  const { split } = figures
  const splitRows = [
    { label: 'Solved', c: split.solved }, { label: 'At L2', c: split.atL2 }, { label: 'On hold', c: split.onHold },
    { label: 'Not started', c: split.notStarted }, { label: 'In progress', c: split.inProgress },
  ]
  const receivedTotal = splitRows.reduce((n, r) => n + r.c.count, 0)
  return (
    <Card title={title ?? "Why isn't completion higher?"} description="What became of the tickets received in the period.">
      {receivedTotal === 0 ? (
        <Text style={s.muted}>No tickets were received in this period.</Text>
      ) : (
        <>
          <View wrap={false} style={{ marginBottom: 10 }}>
            <StackedBar width={INNER} segments={splitRows.map((r, i) => ({ label: r.label, value: r.c.count, color: C.chart[i] }))} />
          </View>
          <Table
            cols={[{ header: 'Status at the end of the period', flex: 3 }, { header: 'Tickets', flex: 1, align: 'right' }, { header: '% of received', flex: 1.2, align: 'right' }]}
            rows={splitRows.map((r, i) => [
              <View key="l" style={{ flexDirection: 'row', alignItems: 'center' }}><Swatch color={C.chart[i]} /><Text style={{ fontFamily: FONT.regular, fontSize: 8.5, marginLeft: 5 }}>{r.label}</Text></View>,
              String(r.c.count),
              `${fmt1((r.c.count / receivedTotal) * 100)}%`,
            ])}
          />
        </>
      )}
    </Card>
  )
}

/** A custom chart block, drawn for print: every type of the editor, the radar and radial included. */
function CustomChartCard({ block, result }: { block: Extract<ReportBlock, { type: 'chart' }>; result: ChartResult }) {
  const c = block.chart
  const fmt = (v: number) => formatChartValue(c.measure, v)
  const description = [chartSummary(c, result), chartFilterText(c) && `Filtered by ${chartFilterText(c)}.`].filter(Boolean).join(' ')
  const series = result.series && result.matrix
    ? result.series.map((s, i) => ({ name: s.label, values: result.matrix![i] }))
    : [{ name: CHART_MEASURE_INFO[c.measure].label, values: result.values }]
  const inPeriod = result.inPeriod ?? []
  const weekly = c.split === 'week'
  let chart: ReactNode
  let legend = series.length > 1
  switch (c.type) {
    case 'line':
    case 'area':
      chart = <MultiLineChart width={INNER} labels={result.labels} series={series} inPeriod={inPeriod} area={c.type === 'area'} format={fmt} />
      break
    case 'stacked':
      chart = weekly
        ? <StackedColumnChart width={INNER} labels={result.labels} series={series} inPeriod={inPeriod} format={fmt} />
        : <StackedHBarChart width={INNER} labels={result.labels} series={series} format={fmt} />
      break
    case 'radar':
      chart = result.labels.length >= 3
        ? <RadarPdfChart width={INNER} labels={result.labels} series={series} format={fmt} />
        : <HBarChart width={INNER} format={fmt} rows={result.labels.map((label, i) => ({ label, value: result.values[i] }))} />
      break
    case 'radial':
      legend = false
      chart = (
        <RadialPdfChart format={fmt} max={CHART_MEASURE_INFO[c.measure].unit === '%' ? Math.max(100, ...result.values.map(v => v ?? 0)) : undefined}
          rows={result.labels.map((label, i) => ({ label, value: result.values[i] }))} />
      )
      break
    case 'donut':
      legend = false
      chart = <StackedBar width={INNER} segments={result.labels.map((l, i) => ({ label: `${l}: ${fmt(result.values[i] ?? 0)}`, value: result.values[i] ?? 0, color: seriesColor(i) }))} />
      break
    default:
      chart = weekly
        ? <ColumnChart width={INNER} labels={result.labels} values={result.values} inPeriod={inPeriod} format={fmt} />
        : <HBarChart width={INNER} format={fmt} rows={result.labels.map((label, i) => ({ label, value: result.values[i] }))} />
  }
  return (
    <Card title={block.title || defaultChartTitle(c)} description={description || undefined} keepTogether>
      <View>
        {chart}
        {legend && <SeriesLegend series={series} line={c.type === 'line' || c.type === 'area' || c.type === 'radar'} />}
      </View>
    </Card>
  )
}

const FIGURE_CARD: Record<FigureBlockId, (props: SectionProps) => ReactNode> = {
  overview: OverviewCard,
  demand: DemandCard,
  backlog: BacklogCard,
  completionSplit: CompletionSplitCard,
}

/** Heading/Text/Image blocks reuse the rich-text block renderer (it already handles standalone headings and figures). */
function reportBlockToPdfBlocks(block: ReportBlock): Block[] {
  switch (block.type) {
    case 'heading':
      return block.text.trim() ? [{ type: 'heading', runs: [{ text: block.text }] }] : []
    case 'text': {
      const body = parseReportHtml(block.html)
      return block.title && body.length ? [{ type: 'heading', runs: [{ text: block.title }] }, ...body] : body
    }
    case 'image':
      return block.src
        ? [{ type: 'figure', src: block.src, alt: block.alt, align: 'center', size: 'full', width: block.width || null, height: block.height || null, caption: [] }]
        : []
    default:
      return []
  }
}

// ---------------------------------------------------------------- document

export default function ReportDocument({ data }: { data: ReportPdfData }) {
  const title = pdfText(data.title)
  return (
    <Document title={title} author="TicketFlow" subject="LLD Support report" creator="TicketFlow" producer="TicketFlow">
      <Page size="A4" style={s.page} wrap>
        <Header data={data} />

        {!data.figures && (
          <View style={s.card}><Text style={s.muted}>No figures are stored for this report.</Text></View>
        )}

        {data.blocks.map(block => {
          if (block.type === 'figure') {
            if (!data.figures || isFigureEmpty(block.figureId, data.figures)) return null
            const FigureCard = FIGURE_CARD[block.figureId]
            return <React.Fragment key={block.id}>{FigureCard({ data, figures: data.figures, title: block.title })}</React.Fragment>
          }
          if (block.type === 'page_break') return <View key={block.id} break />
          if (block.type === 'chart') {
            const result = data.figures?.charts?.[block.id]
            if (!result || isChartEmpty(result)) return null
            return <React.Fragment key={block.id}><CustomChartCard block={block} result={result} /></React.Fragment>
          }
          const pdfBlocks = reportBlockToPdfBlocks(block)
          if (!pdfBlocks.length) return null
          return (
            <View key={block.id} style={{ marginBottom: 10 }}>
              <Blocks blocks={pdfBlocks} images={data.images} textWidth={INNER} />
            </View>
          )
        })}

        <View style={{ marginTop: 4 }}>
          <View minPresenceAhead={140}><Text style={{ ...s.h2, marginBottom: 8 }}>Definitions</Text></View>
          {data.definitions.map(d => (
            <View key={d.title} wrap={false} style={{ marginBottom: 6 }}>
              <Text style={{ fontFamily: FONT.bold, fontSize: 8.5 }}>{pdfText(d.title)}</Text>
              <Text style={{ ...s.muted, fontSize: 8, lineHeight: 1.4 }}>{pdfText(d.text)}</Text>
            </View>
          ))}
        </View>

        <PageFooter title={title} />
      </Page>
    </Document>
  )
}
