/**
 * The Trends page as a PDF (A4 portrait, M.Design palette, Figtree + JetBrains Mono): the same key figures,
 * decisions, charts and tables as src/app/(app)/dashboard/trends/TrendsView.tsx, and the same sentences
 * (both read them from trends/narrative.ts).
 */
import React, { type ReactNode } from 'react'
import { Circle, Document, Page, Path, Polyline, Rect, Svg, Text, View } from '@react-pdf/renderer'
import type { TrendsData, PartnerRow, PromiseSection, TopicRow } from '@/app/(app)/dashboard/trends/types'
import { countWord, isFarBelow, monthAxisLabels, periodLine, type Finding } from '@/app/(app)/dashboard/trends/findings'
import { OTHER_PARTNERS, fmtDays, fmtN, fmtNum, fmtPct } from '@/app/(app)/dashboard/trends/format'
import { countDelta, days, ptsDelta, trendsNarrative, unitOf, valueOf, type StatDelta, type TrendsNarrative } from '@/app/(app)/dashboard/trends/narrative'
import { formatNumericDateTime } from '@/lib/business-days'
import { formatYmd } from '@/lib/time-frames'
import type { TileModel } from './format'
import { CARD_PAD, Card, Mark, Num, PageFooter, Table, Tile, s, type Col } from './primitives'
import { BarCell, LegendLine, MonthColumnChart, MonthLineChart } from './trend-charts'
import { C, CONTENT_WIDTH, FONT, pdfText } from './theme'

export interface TrendsPdfData {
  data: TrendsData
  /** "Partner ZTE · Status Done", '' when no filter is set. */
  filterLine: string
  exportedBy: string
  generatedAt: Date
}

const INNER = CONTENT_WIDTH - CARD_PAD * 2 - 2
const GAP = 8
const HALF = (CONTENT_WIDTH - GAP) / 2
const HALF_INNER = HALF - CARD_PAD * 2 - 2
/** The avoidable section's 1 : 2 columns. */
const NARROW = (CONTENT_WIDTH - GAP) * 0.34
const WIDE = CONTENT_WIDTH - GAP - NARROW
const NARROW_INNER = NARROW - CARD_PAD * 2 - 2
const WIDE_INNER = WIDE - CARD_PAD * 2 - 2
const NO_TOPIC = 'No topic'

// ---------------------------------------------------------------- page furniture

function Header({ data, filterLine, exportedBy, generatedAt }: TrendsPdfData) {
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        <Mark />
        <View style={{ marginLeft: 9 }}>
          <Text style={{ fontFamily: FONT.bold, fontSize: 11, color: C.ink }}>
            Ticket<Text style={{ color: C.brandStrong }}>Flow</Text>
          </Text>
          <Text style={s.caption}>L1 Support</Text>
        </View>
      </View>
      <Text style={s.eyebrow}>{`Trends report · ${data.period.label}`}</Text>
      <Text style={{ fontFamily: FONT.bold, fontSize: 24, lineHeight: 1.2, color: C.ink, marginTop: 4 }}>Trends</Text>
      <Text style={{ fontFamily: FONT.regular, fontSize: 10.5, color: C.ink, marginTop: 3 }}>{pdfText(periodLine(data))}</Text>
      {filterLine ? (
        <View style={{ marginTop: 7, alignSelf: 'flex-start', backgroundColor: C.tealSubtle, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 9 }}>
          <Text style={{ fontFamily: FONT.semibold, fontSize: 8, color: C.brandStrong }}>{pdfText(`Filtered: ${filterLine}`)}</Text>
        </View>
      ) : null}
      <Text style={{ ...s.muted, marginTop: 6 }}>
        {`Exported by ${pdfText(exportedBy)}  ·  Generated ${formatNumericDateTime(generatedAt)} (Brussels)`}
      </Text>
      <View style={{ height: 2, backgroundColor: C.tileTeal, marginTop: 10, borderRadius: 1 }} />
    </View>
  )
}

/**
 * A page section: heading and its one-sentence takeaway (the page's `Section`). The heading never ends a page on
 * its own: it is kept on the same page as the section's first block.
 */
function Section({ title, takeaway, children }: { title: string; takeaway: string; children: ReactNode }) {
  const [first, ...rest] = React.Children.toArray(children)
  return (
    <View style={{ marginTop: 6 }}>
      <View wrap={false}>
        <View style={{ marginBottom: 8 }}>
          <Text style={{ fontFamily: FONT.bold, fontSize: 15, color: C.ink }}>{title}</Text>
          <Text style={{ fontFamily: FONT.regular, fontSize: 9.5, color: C.inkMuted, marginTop: 2, lineHeight: 1.35 }}>{pdfText(takeaway)}</Text>
        </View>
        {first}
      </View>
      {rest}
    </View>
  )
}

const Note = ({ children }: { children: string }) => <Text style={{ ...s.caption, marginTop: 6 }}>{pdfText(children)}</Text>

const Row = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>{children}</View>

// ---------------------------------------------------------------- key figures

const tileOf = (label: string, value: string, unit: string | undefined, delta: StatDelta | undefined): TileModel => ({
  label, value, unit,
  delta: delta ? { text: delta.value, direction: delta.direction, tone: delta.tone, previous: delta.label } : undefined,
})

function KeyFigures({ data, n }: { data: TrendsData; n: TrendsNarrative }) {
  const { promise: p, demand: d, avoidable: a } = data
  const tiles: { tile: TileModel; note: string; highlight?: boolean }[] = [
    {
      tile: tileOf('Within promise', valueOf(n.within), unitOf(n.within), ptsDelta(p.withinPromise, 'up')),
      note: `Resolved within ${p.promiseDays} business days. Typical fix: ${n.typicalFix}.`,
      highlight: true,
    },
    { tile: tileOf('Open backlog', fmtN(d.openNow), 'tickets', n.backlogDelta), note: `Open on ${formatYmd(n.today)}` },
    {
      tile: tileOf('Received', fmtN(d.received.current), 'tickets', countDelta(d.received)),
      note: `${fmtN(Math.round(d.perMonth.current))} a month · ${fmtN(d.resolved.current)} resolved`,
    },
    {
      tile: tileOf('Escalated to L2', valueOf(p.escalated.current.pct), unitOf(p.escalated.current.pct), ptsDelta(p.escalated, 'down')),
      note: `${fmtN(p.escalated.current.count)} tickets${p.l2MedianDays != null ? ` · L2 median ${days(p.l2MedianDays)}` : ''}`,
    },
    {
      tile: tileOf('Avoidable', valueOf(n.av.pct), unitOf(n.av.pct), ptsDelta(a.avoidable, 'down')),
      note: `${fmtN(n.av.count)} tickets answerable from the docs`,
    },
  ]
  return (
    <View style={{ flexDirection: 'row', marginBottom: 14 }} wrap={false}>
      {tiles.map((t, i) => (
        <React.Fragment key={t.tile.label}>
          {i > 0 && <View style={{ width: 6 }} />}
          <Tile tile={t.tile} note={t.note} highlight={t.highlight} />
        </React.Fragment>
      ))}
    </View>
  )
}

// ---------------------------------------------------------------- decisions

/** The DS icons of the four findings (lucide paths on a 24 grid), stroked. */
function FindingIcon({ icon, color, size = 14 }: { icon: Finding['icon']; color: string; size?: number }) {
  const st = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {icon === 'clock' && <><Circle cx={12} cy={12} r={10} {...st} /><Polyline points="12 6 12 12 16 14" {...st} /></>}
      {icon === 'triangle-alert' && <><Path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" {...st} /><Path d="M12 9v4" {...st} /><Path d="M12 17h.01" {...st} /></>}
      {icon === 'arrow-up-right' && <><Path d="M7 7h10v10" {...st} /><Path d="M7 17 17 7" {...st} /></>}
      {icon === 'file-text' && <><Path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" {...st} /><Path d="M14 2v4a2 2 0 0 0 2 2h4" {...st} /><Path d="M10 9H8" {...st} /><Path d="M16 13H8" {...st} /><Path d="M16 17H8" {...st} /></>}
    </Svg>
  )
}

function DecisionCard({ f }: { f: Finding }) {
  const fg = f.alarm ? C.no : C.brandStrong
  return (
    <View wrap={false} style={{ ...s.card, width: HALF, flexDirection: 'row' }}>
      <View style={{ width: 28, height: 28, borderRadius: 6, backgroundColor: f.alarm ? C.noSubtle : C.tealSubtle, borderBottomWidth: 1.5, borderBottomColor: C.grout, alignItems: 'center', justifyContent: 'center' }}>
        <FindingIcon icon={f.icon} color={fg} />
      </View>
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={s.eyebrow}>{f.eyebrow}</Text>
        <Text style={{ fontFamily: FONT.bold, fontSize: 10.5, color: C.ink, marginTop: 3, lineHeight: 1.25 }}>{pdfText(f.title)}</Text>
        <Text style={{ ...s.muted, marginTop: 4, lineHeight: 1.4 }}>{pdfText(f.text)}</Text>
      </View>
    </View>
  )
}

function Decisions({ findings }: { findings: Finding[] }) {
  const rows: Finding[][] = []
  for (let i = 0; i < findings.length; i += 2) rows.push(findings.slice(i, i + 2))
  return (
    <>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {r.map(f => <DecisionCard key={f.key} f={f} />)}
        </View>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- tables

const EmptyRow = (cols: number) => [<Text key="e" style={s.muted}>No tickets in this period.</Text>, ...Array(cols - 1).fill('')]

/** Width of a column of a full-width Table (for the bar cells, which need a width in points). */
function colWidth(cols: Col[], index: number, tableWidth = INNER) {
  const total = cols.reduce((n, c) => n + c.flex, 0)
  return ((tableWidth - 14) * cols[index].flex) / total - 4
}

function shareScale(maxShare: number): number {
  if (maxShare <= 0) return 1
  const step = maxShare > 20 ? 5 : 2
  return Math.ceil(maxShare / step) * step
}

function CategoryTable({ rows, overallPct }: { rows: PromiseSection['byCategory']; overallPct: number | null }) {
  const shown = rows.filter(r => r.resolved > 0)
  const worst = shown.filter(r => r.withinPromisePct != null).sort((a, b) => (a.withinPromisePct as number) - (b.withinPromisePct as number))[0]
  const flagged = worst && overallPct != null && (worst.withinPromisePct as number) < overallPct ? worst.category : null
  const cols: Col[] = [{ header: 'Category', flex: 3.1 }, { header: 'Resolved', flex: 2.3, align: 'right' }, { header: 'In promise', flex: 2.6, align: 'right' }, { header: 'Days', flex: 2, align: 'right' }]
  return (
    <Table
      cols={cols}
      rows={shown.length === 0 ? [EmptyRow(4)] : shown.map(r => {
        const bad = r.category === flagged
        const color = bad ? C.no : undefined
        return [
          <Text key="c" style={{ fontFamily: bad ? FONT.bold : FONT.regular, fontSize: 8.5, color: color ?? C.ink }}>{r.label}</Text>,
          <Num key="r" color={color} bold={bad}>{fmtN(r.resolved)}</Num>,
          <Num key="p" color={color} bold={bad}>{fmtPct(r.withinPromisePct)}</Num>,
          <Num key="d" color={color} bold={bad}>{fmtDays(r.medianDays)}</Num>,
        ]
      })}
    />
  )
}

function Facts({ items }: { items: { label: string; value: string; alarm?: boolean }[] }) {
  return (
    <View style={{ marginTop: 8 }}>
      {items.map(it => (
        <View key={it.label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderTopWidth: 1, borderTopColor: C.line }}>
          <Text style={{ fontFamily: FONT.regular, fontSize: 8.5, color: C.ink }}>{pdfText(it.label)}</Text>
          <Text style={{ fontFamily: it.alarm ? FONT.monoBold : FONT.mono, fontSize: 8.5, color: it.alarm ? C.no : C.ink }}>{pdfText(it.value)}</Text>
        </View>
      ))}
    </View>
  )
}

/** A table caption: bold title, then a muted note (the page's `md-table__caption`). */
const Caption = ({ title, note }: { title: string; note: string }) => (
  <Text style={{ marginBottom: 6 }}>
    <Text style={{ fontFamily: FONT.bold, fontSize: 10.5, color: C.ink }}>{title}</Text>
    <Text style={s.muted}>{pdfText(`  ·  ${note}`)}</Text>
  </Text>
)

function PartnersTable({ rows, overallPct }: { rows: PartnerRow[]; overallPct: number | null }) {
  const scale = shareScale(Math.max(0, ...rows.map(r => r.sharePct)))
  const cols: Col[] = [
    { header: 'Partner', flex: 1.8 }, { header: 'Tickets', flex: 0.9, align: 'right' }, { header: 'Share', flex: 2.1 },
    { header: 'Within promise', flex: 2.8 }, { header: 'Avoidable', flex: 1.1, align: 'right' }, { header: 'Avoidable %', flex: 1.3, align: 'right' },
  ]
  const flags = rows.map(r => r.partner !== OTHER_PARTNERS && isFarBelow(r.withinPromisePct, overallPct))
  return (
    <Card>
      <Caption title="Partners" note={`sorted by tickets; the dark tick marks the ${fmtPct(overallPct)} average; red rows are far below it`} />
      <Table
        cols={cols}
        rowStyle={i => (flags[i] ? { backgroundColor: C.noSubtle } : undefined)}
        rows={rows.length === 0 ? [EmptyRow(6)] : rows.map((r, i) => {
          const other = r.partner === OTHER_PARTNERS
          const bad = flags[i]
          return [
            <Text key="p" style={{ fontFamily: other ? FONT.regular : FONT.semibold, fontSize: 8.5, color: other ? C.inkMuted : C.ink }}>{pdfText(r.partner)}</Text>,
            <Num key="t">{fmtN(r.received.current)}</Num>,
            <BarCell key="s" pct={r.sharePct} scale={scale} width={colWidth(cols, 2)} muted={other} onTint={bad} value={fmtPct(r.sharePct)} />,
            <View key="w" style={{ flexDirection: 'row', alignItems: 'center' }}>
              <BarCell pct={r.withinPromisePct} scale={100} width={colWidth(cols, 3) - 14} muted={other} onTint={bad} tick={overallPct}
                value={fmtPct(r.withinPromisePct)} valueColor={bad ? C.no : undefined} valueBold={bad} />
              {/* Far below average: the page's warning icon (the caption and the red row say what it means). */}
              <View style={{ width: 14, alignItems: 'flex-end' }}>{bad ? <FindingIcon icon="triangle-alert" color={C.no} size={10} /> : null}</View>
            </View>,
            <Num key="a">{fmtN(r.avoidable)}</Num>,
            <Num key="ap">{fmtPct(r.avoidablePct)}</Num>,
          ]
        })}
      />
    </Card>
  )
}

function TopicsTable({ rows, writeFirst }: { rows: TopicRow[]; writeFirst: string | null }) {
  const scale = shareScale(Math.max(0, ...rows.map(r => r.sharePct)))
  const topRate = rows
    .filter(r => r.topic !== NO_TOPIC && r.topic !== writeFirst && r.received.current >= 10 && r.avoidablePct != null)
    .sort((a, b) => (b.avoidablePct as number) - (a.avoidablePct as number))[0]?.topic
  const cols: Col[] = [
    { header: 'Topic', flex: 2.6 }, { header: 'Tickets', flex: 0.9, align: 'right' }, { header: 'Share', flex: 2.1 },
    { header: 'Mostly from', flex: 1.9 }, { header: 'Avoidable', flex: 1.1, align: 'right' }, { header: 'Avoidable %', flex: 1.3, align: 'right' },
  ]
  return (
    <Card>
      <Caption title="Issue topics" note="avoidable tickets show which doc pages pay off first" />
      <Table
        cols={cols}
        rowStyle={i => (rows[i]?.topic === writeFirst ? { backgroundColor: C.tealSubtle } : undefined)}
        rows={rows.length === 0 ? [EmptyRow(6)] : rows.map(r => {
          const none = r.topic === NO_TOPIC
          const first = r.topic === writeFirst
          return [
            <View key="t" style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
              <Text style={{ fontFamily: first ? FONT.semibold : FONT.regular, fontSize: 8.5, color: none ? C.inkMuted : C.ink, marginRight: 4 }}>{pdfText(r.topic)}</Text>
              {first ? (
                <View style={{ backgroundColor: C.tileTeal, borderRadius: 3, paddingVertical: 1, paddingHorizontal: 4 }}>
                  <Text style={{ fontFamily: FONT.bold, fontSize: 6, color: C.surface100, textTransform: 'uppercase', letterSpacing: 0.4 }}>Write first</Text>
                </View>
              ) : null}
            </View>,
            <Num key="n">{fmtN(r.received.current)}</Num>,
            <BarCell key="s" pct={r.sharePct} scale={scale} width={colWidth(cols, 2)} muted={none} onTint={first} value={fmtPct(r.sharePct)} />,
            r.topPartner?.partner
              ? <Text key="p" style={{ fontFamily: FONT.regular, fontSize: 8.5, color: C.ink }}>
                  {pdfText(r.topPartner.partner)}<Text style={{ fontFamily: FONT.mono, fontSize: 7.5, color: C.inkMuted }}>{`  ${fmtNum(r.topPartner.pct)}%`}</Text>
                </Text>
              : <Text key="p" style={s.muted}>Not reported</Text>,
            <Num key="a" bold={first}>{fmtN(r.avoidable)}</Num>,
            <Num key="ap" bold={first || r.topic === topRate}>{fmtPct(r.avoidablePct)}</Num>,
          ]
        })}
      />
    </Card>
  )
}

// ---------------------------------------------------------------- avoidable figures

function Figure({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={{ fontFamily: FONT.semibold, fontSize: 8, color: C.inkMuted }}>{label}</Text>
      <Text style={{ marginTop: 3 }}>
        <Text style={{ fontFamily: FONT.bold, fontSize: 18, color: C.ink }}>{value}</Text>
        <Text style={{ fontFamily: FONT.regular, fontSize: 8.5, color: C.inkMuted }}>{pdfText(` ${unit}`)}</Text>
      </Text>
    </View>
  )
}

function ProgressBar({ value, max, width }: { value: number; max: number; width: number }) {
  return (
    <Svg width={width} height={8} viewBox={`0 0 ${width} 8`}>
      <Rect x={0} y={0} width={width} height={8} rx={2} fill={C.surface200} />
      {value > 0 && <Rect x={0} y={0} width={Math.min(1, value / (max || 1)) * width} height={8} rx={2} fill={C.chart[0]} />}
    </Svg>
  )
}

// ---------------------------------------------------------------- document

export default function TrendsDocument(props: TrendsPdfData) {
  const { data } = props
  const { promise: p, demand: d, sources: so, avoidable: a } = data
  const n = trendsNarrative(data)
  const title = `Trends report · ${data.period.label}`
  const partialLast = (months: { partial: boolean }[]) => months[months.length - 1]?.partial ?? false

  return (
    <Document title={title} author="TicketFlow" subject="L1 Support trends" creator="TicketFlow" producer="TicketFlow">
      <Page size="A4" style={s.page} wrap>
        <Header {...props} />
        <KeyFigures data={data} n={n} />

        {n.findings.length > 0 && (
          <Section title="Needs a decision" takeaway={`${countWord(n.findings.length)} ${n.findings.length === 1 ? 'finding' : 'findings'} from this period, each with the next step.`}>
            <Decisions findings={n.findings} />
          </Section>
        )}

        <Section title="Service promise" takeaway={n.promiseTakeaway}>
          <Card title="Within promise, month by month" description={n.under90Text} keepTogether>
            <MonthLineChart
              width={INNER}
              labels={monthAxisLabels(n.promiseMonths)}
              series={[{ name: 'Within promise', color: C.chart[0], values: n.promiseValues }]}
              yMin={n.yMin} yMax={100} yStep={5} yTick={v => `${v}%`}
              partialLast={partialLast(n.promiseMonths)}
              dots
              average={n.within != null ? { value: n.within, label: `Average ${fmtPct(n.within)}` } : undefined}
              flag={v => v < 90}
              flagLabel={v => `${fmtN(Math.round(v))}%`}
            />
            <Note>{`Axis starts at ${n.yMin}%.${n.star} Source: TicketFlow, resolved tickets.`}</Note>
          </Card>
          <Card title="Where the promise breaks" description="Resolved tickets by category." keepTogether>
            <CategoryTable rows={p.byCategory} overallPct={n.within} />
            <Facts items={[
              { label: 'Escalated to L2', value: `${fmtN(p.escalated.current.count)} · ${fmtPct(p.escalated.current.pct)}` },
              { label: 'L2 median resolution', value: p.l2MedianDays == null ? '—' : days(p.l2MedianDays), alarm: n.l2Late },
              { label: `Took over ${days(p.p90Days.current)}`, value: '1 in 10' },
            ]} />
          </Card>
        </Section>

        <Section title="Demand and backlog" takeaway={n.demandTakeaway}>
          <View wrap={false}>
            <Row>
              <Card title="Received vs resolved" description={n.resolvedSub} style={{ width: HALF, marginRight: GAP }}>
                <View style={{ flexDirection: 'row', marginBottom: 4 }}>
                  <LegendLine color={C.chart[0]} label="Received" />
                  <LegendLine color={C.chart[1]} label="Resolved" />
                </View>
                <MonthLineChart
                  width={HALF_INNER}
                  height={150}
                  labels={n.monthLabels}
                  series={[
                    { name: 'Received', color: C.chart[0], values: d.monthly.map(m => m.received) },
                    { name: 'Resolved', color: C.chart[1], values: d.monthly.map(m => m.resolved) },
                  ]}
                  yMin={0} yMax={n.rrAxis.max} yStep={n.rrAxis.step} yTick={v => fmtN(v)}
                  partialLast={!!n.partialMonth}
                />
                {n.partialName ? <Note>{`* ${n.partialName} in progress.`}</Note> : null}
              </Card>
              <Card title="Open tickets at month end" description={n.openSub} style={{ width: HALF }}>
                <MonthColumnChart width={HALF_INNER} height={150} values={n.opens} labels={n.monthLabels} format={fmtN} scaleMax={n.openScale} barFrac={0.7} />
                {n.openNowNote ? <Note>{n.openNowNote}</Note> : null}
              </Card>
            </Row>
          </View>
        </Section>

        <Section title="Who and what drives demand" takeaway={n.sourcesTakeaway}>
          <PartnersTable rows={so.partners} overallPct={n.within} />
          <TopicsTable rows={so.topics} writeFirst={a.docPriorities[0]?.topic ?? null} />
        </Section>

        <Section title="Avoidable demand" takeaway={n.avoidTakeaway}>
          <View wrap={false}>
            <Row>
              <Card title="From ticket to doc page" style={{ width: NARROW, marginRight: GAP }}>
                <Figure label="User could solve it" value={valueOf(a.userCouldSolve.current.pct)} unit="% of tickets" />
                <Figure label="Answer already documented" value={valueOf(a.alreadyDocumented.current.pct)} unit="%" />
                <Figure label="Avoidable" value={fmtN(n.av.count)} unit={`tickets · ${fmtPct(n.av.pct)}`} />
                <View style={{ marginTop: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line }}>
                  <Text style={{ fontFamily: FONT.semibold, fontSize: 8, color: C.ink, marginBottom: 4 }}>{`Doc pages written: ${fmtN(a.docsWritten)} of ${fmtN(n.docsTotal)}`}</Text>
                  <ProgressBar value={a.docsWritten} max={Math.max(1, n.docsTotal)} width={NARROW_INNER} />
                  <Note>{n.docsNote}</Note>
                </View>
              </Card>
              <Card title="Avoidable share, month by month" description={n.avoidSub} style={{ width: WIDE }}>
                <MonthColumnChart
                  width={WIDE_INNER}
                  height={170}
                  values={n.avoidValues}
                  labels={monthAxisLabels(a.monthly)}
                  format={v => `${fmtNum(v)}%`}
                  scaleMax={n.avoidMax / 0.8}
                  barFrac={0.6}
                  brackets={n.avoidBrackets}
                />
                <Note>{`Share of each month's tickets marked avoidable.${n.star}`}</Note>
              </Card>
            </Row>
          </View>
        </Section>

        <PageFooter title={title} />
      </Page>
    </Document>
  )
}
