'use client'

/** The Trends view. A client component (its data is plain JSON) so the charts can measure their width. */
import { useState } from 'react'
import { ProgressBar, Stat } from '@mdesign-solutions/ui'
import { DecisionCard, Note, ReportCard as Card, Section } from '@/components/dashboard/ReportBlocks'
import { formatYmd } from '@/lib/time-frames'
import type { TrendsData } from './types'
import { CategoryTable, PartnersTable, TopicsTable } from './TrendsTables'
import { ColumnChart, LegendItem, LineChart } from './TrendsCharts'
import { countWord, monthAxisLabels, monthName, monthTitle, type Finding } from './findings'
import { fmtN, fmtNum, fmtPct, fmtPts } from './format'
import { countDelta, days, ptsDelta, signed, trendsNarrative, unitOf, valueOf } from './narrative'

/** Which roles can open each finding's next step (the target page's own access rule). */
function canOpen(key: Finding['key'], role: string): boolean {
  switch (key) {
    case 'capacity': return role === 'ADMIN' || role === 'EXTERN_PLUS'
    case 'partner': return true
    case 'escalation': return role === 'ADMIN'
    case 'documentation': return role !== 'EXTERN' && role !== 'EXTERN_PLUS'
  }
}

export default function TrendsView({ data, role }: { data: TrendsData; role: string }) {
  const { promise: p, demand: d, sources: s, avoidable: a } = data
  // Every sentence, subtitle and axis range comes from the shared narrative (the PDF export uses the same).
  const {
    within, today, findings, typicalFix, backlogDelta, promiseMonths, promiseValues, under90Text, yMin,
    promiseTakeaway, promiseAria, l2Late, partialMonth, partialName, star, openNowNote, demandTakeaway, monthLabels,
    resolvedSub, rrAxis, opens, firstOpen, lastOpen, openSub, openScale, sourcesTakeaway, av, avoidTakeaway,
    docsTotal, docsNote, avoidValues, avoidMax, avoidSub, avoidBrackets,
  } = trendsNarrative(data)
  // Received vs resolved: the legend shows or hides each line (never both).
  const [hidden, setHidden] = useState<string[]>([])
  const toggle = (name: string) =>
    setHidden(h => (h.includes(name) ? h.filter(x => x !== name) : h.length === 0 ? [name] : h))

  return (
    <div className="tf-trends__body">
      {/* 2. Headline numbers */}
      <div className="tf-trends__stats">
        <Stat
          highlight
          label="Within promise"
          value={valueOf(within)}
          unit={unitOf(within)}
          delta={ptsDelta(p.withinPromise, 'up')}
          source={`Resolved within ${p.promiseDays} business days. Typical fix: ${typicalFix}.`}
        />
        <Stat label="Open backlog" value={fmtN(d.openNow)} unit="tickets" delta={backlogDelta} source={`Open on ${formatYmd(today)}`} />
        <Stat
          label="Received"
          value={fmtN(d.received.current)}
          unit="tickets"
          delta={countDelta(d.received)}
          source={`${fmtN(Math.round(d.perMonth.current))} a month · ${fmtN(d.resolved.current)} resolved`}
        />
        <Stat
          label="Escalated to L2"
          value={valueOf(p.escalated.current.pct)}
          unit={unitOf(p.escalated.current.pct)}
          delta={ptsDelta(p.escalated, 'down')}
          source={`${fmtN(p.escalated.current.count)} tickets${p.l2MedianDays != null ? ` · L2 median ${days(p.l2MedianDays)}` : ''}`}
        />
        <Stat
          label="Avoidable"
          value={valueOf(av.pct)}
          unit={unitOf(av.pct)}
          delta={ptsDelta(a.avoidable, 'down')}
          source={`${fmtN(av.count)} tickets answerable from the docs`}
        />
      </div>

      {/* 3. Needs a decision */}
      {findings.length > 0 && (
        <Section title="Needs a decision" takeaway={`${countWord(findings.length)} ${findings.length === 1 ? 'finding' : 'findings'} from this period, each with the next step.`}>
          <div className="tf-grid tf-grid--2">
            {findings.map(f => (
              <DecisionCard key={f.key} eyebrow={f.eyebrow} icon={f.icon} alarm={f.alarm} title={f.title} text={f.text}
                action={canOpen(f.key, role) ? f.action : null} />
            ))}
          </div>
        </Section>
      )}

      {/* 4. Service promise */}
      <Section title="Service promise" takeaway={promiseTakeaway}>
        <div className="tf-grid tf-grid--3-2">
          <Card title="Within promise, month by month" sub={under90Text}>
            <LineChart
              width={600}
              left={50}
              labels={monthAxisLabels(promiseMonths)}
              titles={promiseMonths.map(monthTitle)}
              series={[{ name: 'Within promise', color: 'var(--chart-1)', values: promiseValues }]}
              format={v => fmtPct(v)}
              note={i => {
                const m = promiseMonths[i]
                if (m.resolved === 0) return 'No tickets resolved'
                const vs = m.withinPromisePct != null && within != null ? ` · ${fmtPts(Math.round((m.withinPromisePct - within) * 10) / 10)} vs average` : ''
                return `${fmtN(m.resolved)} resolved${vs}`
              }}
              yMin={yMin}
              yMax={100}
              yStep={5}
              yTick={v => `${v}%`}
              partialLast={promiseMonths[promiseMonths.length - 1]?.partial ?? false}
              dots
              average={within != null ? { value: within, label: `Average ${fmtPct(within)}` } : undefined}
              flag={v => v < 90}
              flagLabel={v => `${fmtN(Math.round(v))}%`}
              ariaLabel={promiseAria}
            />
            <Note>Axis starts at {yMin}%.{star} Source: TicketFlow, resolved tickets.</Note>
          </Card>
          <Card title="Where the promise breaks" sub="Resolved tickets by category.">
            <CategoryTable rows={p.byCategory} overallPct={within} />
            <dl className="tf-facts">
              <div><dt className="body-ui">Escalated to L2</dt><dd className="data">{fmtN(p.escalated.current.count)} · {fmtPct(p.escalated.current.pct)}</dd></div>
              <div>
                <dt className="body-ui">L2 median resolution</dt>
                <dd className="data" style={l2Late ? { color: 'var(--status-no)', fontWeight: 700 } : undefined}>{p.l2MedianDays == null ? '—' : days(p.l2MedianDays)}</dd>
              </div>
              <div><dt className="body-ui">Took over {days(p.p90Days.current)}</dt><dd className="data">1 in 10</dd></div>
            </dl>
          </Card>
        </div>
      </Section>

      {/* 5. Demand and backlog */}
      <Section title="Demand and backlog" takeaway={demandTakeaway}>
        <div className="tf-grid tf-grid--2">
          <Card
            title="Received vs resolved"
            sub={resolvedSub}
            aside={
              <div className="tf-legend">
                <LegendItem color="var(--chart-1)" pressed={!hidden.includes('Received')} onToggle={() => toggle('Received')}>Received</LegendItem>
                <LegendItem color="var(--chart-2)" pressed={!hidden.includes('Resolved')} onToggle={() => toggle('Resolved')}>Resolved</LegendItem>
              </div>
            }
          >
            <LineChart
              width={500}
              left={44}
              labels={monthLabels}
              titles={d.monthly.map(monthTitle)}
              hidden={hidden}
              format={fmtN}
              note={i => {
                const gap = d.monthly[i].received - d.monthly[i].resolved
                return gap === 0 ? 'Backlog unchanged by intake' : `${signed(gap)} into the backlog`
              }}
              series={[
                { name: 'Received', color: 'var(--chart-1)', values: d.monthly.map(m => m.received) },
                { name: 'Resolved', color: 'var(--chart-2)', values: d.monthly.map(m => m.resolved) },
              ]}
              yMin={0}
              yMax={rrAxis.max}
              yStep={rrAxis.step}
              yTick={v => fmtN(v)}
              partialLast={!!partialMonth}
              ariaLabel={`Tickets received and resolved per month: ${resolvedSub.toLowerCase()}`}
            />
            {partialName && <Note>* {partialName} in progress.</Note>}
          </Card>
          <Card title="Open tickets at month end" sub={openSub}>
            <ColumnChart
              values={opens}
              labels={monthLabels}
              titles={d.monthly.map(monthTitle)}
              valueLabel={i => (d.monthly[i].partial ? 'Open now' : 'Open at month end')}
              note={i => (i === 0 ? null : `${signed(opens[i] - opens[i - 1])} on ${monthName(d.monthly[i - 1].month)}`)}
              format={fmtN}
              scaleMax={openScale}
              barWidth="70%"
              ariaLabel={`Open tickets at the end of each month, from ${fmtN(firstOpen)} to ${fmtN(lastOpen)}. ${openSub}`}
            />
            {openNowNote && <Note>{openNowNote}</Note>}
          </Card>
        </div>
      </Section>

      {/* 6. Who and what drives demand */}
      <Section title="Who and what drives demand" takeaway={sourcesTakeaway}>
        <PartnersTable rows={s.partners} overallPct={within} />
        <TopicsTable rows={s.topics} writeFirst={a.docPriorities[0]?.topic ?? null} />
      </Section>

      {/* 7. Avoidable demand */}
      <Section title="Avoidable demand" takeaway={avoidTakeaway}>
        <div className="tf-grid tf-grid--1-2">
          <Card title="From ticket to doc page">
            <div className="tf-figs">
              <Figure label="User could solve it" value={valueOf(a.userCouldSolve.current.pct)} unit="% of tickets" />
              <Figure label="Answer already documented" value={valueOf(a.alreadyDocumented.current.pct)} unit="%" />
              <Figure label="Avoidable" value={fmtN(av.count)} unit={`tickets · ${fmtPct(av.pct)}`} />
            </div>
            <div className="tf-figs__foot">
              <ProgressBar value={a.docsWritten} max={Math.max(1, docsTotal)} label={`Doc pages written: ${fmtN(a.docsWritten)} of ${fmtN(docsTotal)}`} showValue={false} />
              <Note>{docsNote}</Note>
            </div>
          </Card>
          <Card title="Avoidable share, month by month" sub={avoidSub}>
            <ColumnChart
              values={avoidValues}
              labels={monthAxisLabels(a.monthly)}
              titles={a.monthly.map(monthTitle)}
              valueLabel={() => 'Avoidable'}
              note={i => `of ${fmtN(a.monthly[i].received)} tickets received`}
              format={v => `${fmtNum(v)}%`}
              scaleMax={avoidMax / 0.8}
              barWidth="60%"
              brackets={avoidBrackets}
              ariaLabel={`Share of each month's tickets marked avoidable. ${avoidSub}`}
            />
            <Note>Share of each month&apos;s tickets marked avoidable.{star}</Note>
          </Card>
        </div>
      </Section>
    </div>
  )
}

function Figure({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="tf-fig">
      <span className="label" style={{ color: 'var(--ink-muted)' }}>{label}</span>
      <div className="tf-fig__value"><span className="heading-md">{value}</span><span className="body-ui">{unit}</span></div>
    </div>
  )
}
