'use client'

import NextLink from 'next/link'
import { EmptyState, Link, Table, type TableColumn } from '@mdesign-solutions/ui'
import { TicketStatusPill } from '@/components/ui/TicketPills'
import ArchiveActions from './ArchiveActions'

export interface ArchivedTicketRow {
  id: string
  ticketNumber: string
  designPartner: string
  issueTopic: string | null
  status: string
  engineerName: string
  /** Already formatted for display. */
  startDate: string
  /** Already formatted for display. */
  archivedAt: string
}

export default function ArchiveTable({ rows, isAdmin }: { rows: ArchivedTicketRow[]; isAdmin: boolean }) {
  const muted = { color: 'var(--ink-muted)' }

  const columns: TableColumn<ArchivedTicketRow>[] = [
    {
      key: 'ticketNumber',
      header: 'Ticket',
      render: t => (
        <Link asChild variant="standalone">
          <NextLink href={`/tickets/${t.id}`} className="font-mono">{t.ticketNumber}</NextLink>
        </Link>
      ),
    },
    { key: 'designPartner', header: 'Partner' },
    { key: 'issueTopic', header: 'Issue topic', render: t => <span style={muted}>{t.issueTopic ?? '—'}</span> },
    { key: 'status', header: 'Status', render: t => <TicketStatusPill status={t.status} /> },
    { key: 'engineer', header: 'Engineer', render: t => <span style={muted}>{t.engineerName}</span> },
    { key: 'startDate', header: 'Start date', render: t => <span className="whitespace-nowrap" style={muted}>{t.startDate}</span> },
    { key: 'archivedAt', header: 'Archived', render: t => <span className="whitespace-nowrap" style={muted}>{t.archivedAt}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end',
      render: t => <ArchiveActions ticketId={t.id} ticketNumber={t.ticketNumber} isAdmin={isAdmin} />,
    },
  ]

  return (
    <Table
      columns={columns}
      rows={rows}
      empty={
        <EmptyState title="No archived tickets" pattern={false}>
          Archived tickets appear here. Restore one to return it to the active list.
        </EmptyState>
      }
    />
  )
}
