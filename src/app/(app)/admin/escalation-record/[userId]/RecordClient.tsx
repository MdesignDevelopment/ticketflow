'use client'

import NextLink from 'next/link'
import { Badge, LineChart, Link, StatusPill, Table, type TableColumn } from '@mdesign-solutions/ui'

export interface RecordRow {
  id: string
  ticketId: string
  ticketNumber: string
  date: string
  reason: string
  evidenceScore: number
  action: string
  verdict: string | null
  verdictLabel: string
  source: string
  note: string
  contest: string
  late: boolean
  selfApproved: boolean
  autoWithdrawn: boolean
}

const TONE = { VALID: 'success', PARTLY_VALID: 'warning', NOT_VALID: 'danger' } as const

const columns: Array<TableColumn<RecordRow>> = [
  {
    key: 'ticketNumber', header: 'Ticket', mono: true,
    render: r => <Link asChild><NextLink href={`/tickets/${r.ticketId}`}>{r.ticketNumber}</NextLink></Link>,
  },
  { key: 'date', header: 'Date' },
  { key: 'reason', header: 'Reason' },
  { key: 'evidenceScore', header: 'Evidence score', align: 'end', mono: true },
  { key: 'action', header: 'Action' },
  {
    key: 'verdict', header: 'Verdict',
    render: r => <StatusPill tone={r.verdict ? TONE[r.verdict as keyof typeof TONE] ?? 'neutral' : 'neutral'}>{r.verdictLabel}</StatusPill>,
  },
  { key: 'source', header: 'Source' },
  { key: 'note', header: 'Note' },
  { key: 'contest', header: 'Contest' },
  {
    key: 'flags', header: 'Flags',
    render: r => (
      <span className="flex flex-wrap gap-1">
        {r.late && <Badge variant="outline">Late</Badge>}
        {r.selfApproved && <Badge variant="outline">Self-approved</Badge>}
        {r.autoWithdrawn && <Badge variant="outline">Auto-withdrawn</Badge>}
        {!r.late && !r.selfApproved && !r.autoWithdrawn && '–'}
      </span>
    ),
  },
]

export function RecordTable({ rows }: { rows: RecordRow[] }) {
  return <Table columns={columns} rows={rows} rowKey="id" density="compact" empty="This engineer has not requested L2 yet." />
}

export function CredibilityChart({ points }: { points: Array<{ month: string; score: number | null }> }) {
  return (
    <LineChart
      title="Credibility by month"
      description="Months with too little data are left blank."
      x={points.map((_, i) => i)}
      series={[{ name: 'Credibility', values: points.map(p => p.score) }]}
      markers="all"
      endLabels={false}
      formatX={x => points[Number(x)]?.month ?? ''}
      formatValue={v => v.toFixed(2)}
    />
  )
}
