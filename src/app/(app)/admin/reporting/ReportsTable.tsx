'use client'

import { EmptyState, Table, type TableColumn } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import { formatNumericDateTime } from '@/lib/business-days'
import { formatRangeText } from '@/lib/report-frames'
import type { ReportSummary } from '@/lib/report-api.server'
import ReportStatusPill from './ReportStatusPill'

const columns: TableColumn<ReportSummary>[] = [
  { key: 'title', header: 'Title', render: r => <AppLink href={`/admin/reporting/${r.id}`}>{r.title}</AppLink> },
  { key: 'period', header: 'Period', render: r => formatRangeText(r.fromDay, r.toDay) },
  { key: 'status', header: 'Status', render: r => <ReportStatusPill status={r.status} /> },
  { key: 'author', header: 'Author', render: r => r.authorName },
  { key: 'updated', header: 'Last edited', render: r => formatNumericDateTime(new Date(r.updatedAt)) },
]

export default function ReportsTable({ reports }: { reports: ReportSummary[] }) {
  if (!reports.length) {
    return (
      <EmptyState title="No reports yet" icon="file-text" pattern={false}>
        Pick a time frame above and create the first report.
      </EmptyState>
    )
  }
  return <Table caption="Reports, newest first" columns={columns} rows={reports} rowKey="id" />
}
