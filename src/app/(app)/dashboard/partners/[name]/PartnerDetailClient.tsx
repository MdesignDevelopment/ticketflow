'use client'

import { useState } from 'react'
import NextLink from 'next/link'
import {
  BarChart, DonutChart, Icon, LineChart, Link, Stat, Table, ToggleButtonGroup, type TableColumn,
} from '@mdesign-solutions/ui'
import PageHeader from '@/components/ui/PageHeader'
import { TicketStatusPill, UrgencyPill } from '@/components/ui/TicketPills'
import { formatDate } from '@/lib/utils'
import { ChartCard, NoChartData, Section } from '../../DashboardParts'

const CAN_FIX_LABEL: Record<string, string> = {
  YES: 'Yes', NO: 'No',
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface Ticket {
  id: string; ticketNumber: string; startDate: string; actualEnd: string | null
  issueTopic: string | null; status: string; urgency: string
  canUserSolve: string; description: string | null
}
interface Props {
  isExtern?: boolean
  partnerName: string
  stats: {
    totalTickets: number; resolvedCount: number; escalationCount: number
    selfSolvableCount: number
  }
  byIssueTopic: { name: string; value: number }[]
  byStatus: { name: string; value: number }[]
  byUrgency: { name: string; value: number }[]
  byCanUserSolve: { name: string; value: number }[]
  byDocStatus: { name: string; value: number }[]
  monthlyTrend: { month: string; total: number; resolved: number }[]
  tickets: Ticket[]
}

type CanFixFilter = 'ALL' | 'YES' | 'NO'

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function PartnerDetailClient({
  isExtern, partnerName, stats, byIssueTopic, byStatus,
  byCanUserSolve, monthlyTrend, tickets,
}: Props) {
  const resolutionRate = stats.totalTickets ? Math.round(stats.resolvedCount / stats.totalTickets * 100) : 0
  const escalationRate = stats.totalTickets ? (stats.escalationCount / stats.totalTickets * 100).toFixed(1) : '0'
  const selfSolvePct = stats.totalTickets ? Math.round(stats.selfSolvableCount / stats.totalTickets * 100) : 0

  const [canFixFilter, setCanFixFilter] = useState<CanFixFilter>('ALL')
  const filteredTickets = canFixFilter === 'ALL' ? tickets : tickets.filter(t => t.canUserSolve === canFixFilter)

  const ticketColumns: TableColumn<Ticket>[] = [
    {
      key: 'ticketNumber',
      header: 'Ticket #',
      mono: true,
      render: t => isExtern ? t.ticketNumber : (
        <Link asChild>
          <NextLink href={`/tickets/${t.id}`}>{t.ticketNumber}</NextLink>
        </Link>
      ),
    },
    {
      key: 'startDate',
      header: 'Date',
      render: t => <span className="whitespace-nowrap" style={{ color: 'var(--ink-muted)' }}>{formatDate(t.startDate)}</span>,
    },
    {
      key: 'issueTopic',
      header: 'Issue topic',
      render: t => (
        <span className="block max-w-[220px] truncate" title={t.issueTopic ?? ''}>
          {t.issueTopic ?? <span style={{ color: 'var(--ink-muted)' }}>—</span>}
        </span>
      ),
    },
    { key: 'status', header: 'Status', render: t => <TicketStatusPill status={t.status} /> },
    { key: 'urgency', header: 'Urgency', render: t => <UrgencyPill urgency={t.urgency} /> },
    {
      key: 'canUserSolve',
      header: 'Can fix',
      render: t => <span style={{ color: 'var(--ink-muted)' }}>{CAN_FIX_LABEL[t.canUserSolve] ?? t.canUserSolve}</span>,
    },
  ]

  return (
    <div className="tf-page">
      <PageHeader
        back={
          <Link asChild variant="standalone" muted>
            <NextLink href="/dashboard" className="inline-flex items-center gap-1">
              <Icon name="arrow-left" size={16} />
              Back to dashboard
            </NextLink>
          </Link>
        }
        eyebrow="Partner report"
        title={partnerName}
        description={`${stats.totalTickets.toLocaleString()} total tickets · All time`}
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print-avoid-break">
        <Stat label="Total tickets" value={stats.totalTickets.toLocaleString()} highlight />
        <Stat label="Resolution rate" value={resolutionRate} unit="%" source={`${stats.resolvedCount.toLocaleString()} resolved`} />
        <Stat label="Escalations" value={stats.escalationCount} source={`${escalationRate}% escalation rate`} />
        <Stat label="User can fix" value={selfSolvePct} unit="%" source={`${stats.selfSolvableCount.toLocaleString()} tickets`} />
      </div>

      {/* Issue Distribution */}
      <Section
        title="Issue distribution"
        description="Most frequently submitted issue topics from this partner — ranked by volume"
      >
        <ChartCard title={`Top issue topics — ${partnerName}`} sub="Ticket count per issue topic">
          {byIssueTopic.length ? (
            <BarChart
              title={`Top issue topics — ${partnerName}`}
              hideTitle
              orientation="horizontal"
              showValues
              categories={byIssueTopic.map(d => d.name)}
              series={[{ name: 'Tickets', values: byIssueTopic.map(d => d.value) }]}
            />
          ) : <NoChartData />}
        </ChartCard>
      </Section>

      {/* Can User Solve + Status */}
      <Section
        title="Self-service potential and status"
        description="Can users resolve these issues without engineer involvement? And what is the current resolution status?"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Can user solve?" sub="Training and documentation opportunity breakdown">
            {byCanUserSolve.length ? (
              <DonutChart
                title="Can user solve?"
                hideTitle
                centerLabel="Tickets"
                data={byCanUserSolve.map(d => ({ label: d.name, value: d.value }))}
              />
            ) : <NoChartData />}
          </ChartCard>

          <ChartCard title="Ticket status" sub="Current resolution state of all tickets">
            {byStatus.length ? (
              <BarChart
                title="Ticket status"
                hideTitle
                orientation="horizontal"
                showValues
                categories={byStatus.map(d => d.name)}
                series={[{ name: 'Tickets', values: byStatus.map(d => d.value) }]}
              />
            ) : <NoChartData />}
          </ChartCard>
        </div>
      </Section>

      {/* Monthly Trend */}
      <Section
        title="Monthly volume trend"
        description="Ticket submission and resolution over time — identify peaks, seasonal patterns, and improvement trends."
      >
        <ChartCard title="Monthly tickets — total vs resolved" sub="Total logged and resolved tickets per month">
          {monthlyTrend.length ? (
            <LineChart
              title="Monthly tickets — total vs resolved"
              hideTitle
              area
              x={monthlyTrend.map((_, i) => i)}
              formatX={x => monthlyTrend[Number(x)]?.month ?? ''}
              series={[
                { name: 'Total logged', values: monthlyTrend.map(m => m.total) },
                { name: 'Resolved', values: monthlyTrend.map(m => m.resolved) },
              ]}
              height={220}
            />
          ) : <NoChartData />}
        </ChartCard>
      </Section>

      {/* Ticket List */}
      <Section
        title={`All tickets (${filteredTickets.length}${canFixFilter !== 'ALL' ? ` of ${tickets.length}` : ''})`}
        description="Complete ticket list for this partner — click any ticket to view full details"
      >
        <div>
          <ToggleButtonGroup
            label="Filter tickets by whether the user can fix them"
            size="sm"
            value={canFixFilter}
            onChange={v => { if (v) setCanFixFilter(v as CanFixFilter) }}
            items={[
              { value: 'ALL', label: `All (${tickets.length})` },
              { value: 'YES', label: `Can fix (${tickets.filter(t => t.canUserSolve === 'YES').length})` },
              { value: 'NO', label: `Cannot fix (${tickets.filter(t => t.canUserSolve === 'NO').length})` },
            ]}
          />
        </div>
        <Table
          className="max-h-[520px] overflow-y-auto"
          columns={ticketColumns}
          rows={filteredTickets}
          rowKey="id"
          density="compact"
          stickyHeader
          empty="No tickets match this filter."
        />
      </Section>
    </div>
  )
}
