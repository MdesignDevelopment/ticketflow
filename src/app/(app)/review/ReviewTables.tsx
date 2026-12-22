'use client'

import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { Badge, EmptyState, Link, StatusPill, Table, type TableColumn } from '@mdesign-solutions/ui'
import { UrgencyPill } from '@/components/ui/TicketPills'

/** A pending request in the queue. Formatted on the server; never a credibility score. */
export interface PendingRow {
  id: string
  ticketNumber: string
  urgent: boolean
  requesterName: string
  reasonLabel: string
  evidenceScore: number
  routeLabel: string
  /** Business hours since the request, e.g. "2 h 15 min". */
  waiting: string
  overdue: boolean
  canDecide: boolean
}

/** An approved request that needs an admin verdict. */
export interface VerdictRow {
  id: string
  ticketNumber: string
  requesterName: string
  reasonLabel: string
  /** "Mon 21 Dec". */
  approvedOn: string
  why: string
  canDecide: boolean
}

/** A contested decision waiting for an admin to settle it. */
export interface ContestRow {
  id: string
  ticketNumber: string
  requesterName: string
  reasonLabel: string
  /** "Mon 21 Dec". */
  contestedOn: string
  canDecide: boolean
}

const muted = { color: 'var(--ink-muted)', margin: 0 }

/** The ticket number: a link to the request when the viewer may decide it, plain text and why not otherwise. */
function TicketCell({ row }: { row: { id: string; ticketNumber: string; canDecide: boolean } }) {
  if (row.canDecide) {
    return (
      <Link asChild variant="standalone">
        <NextLink href={`/review/${row.id}`} className="font-mono">{row.ticketNumber}</NextLink>
      </Link>
    )
  }
  return (
    <span className="flex flex-col">
      <span className="font-mono">{row.ticketNumber}</span>
      <span className="body-sm" style={muted}>You can&apos;t decide this one</span>
    </span>
  )
}

const pendingColumns: Array<TableColumn<PendingRow>> = [
  {
    key: 'ticketNumber',
    header: 'Ticket',
    render: r => (
      <span className="flex flex-wrap items-center gap-2">
        <TicketCell row={r} />
        {r.urgent && <UrgencyPill urgency="HIGH" />}
      </span>
    ),
  },
  { key: 'requesterName', header: 'Requested by' },
  { key: 'reasonLabel', header: 'Reason' },
  { key: 'evidenceScore', header: 'Evidence score', align: 'end', mono: true },
  { key: 'routeLabel', header: 'Suggested route', render: r => <Badge>{r.routeLabel}</Badge> },
  {
    key: 'waiting',
    header: 'Waiting',
    render: r => (
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-mono whitespace-nowrap">{r.waiting}</span>
        {r.overdue && <StatusPill tone="warning">Overdue</StatusPill>}
      </span>
    ),
  },
]

const verdictColumns: Array<TableColumn<VerdictRow>> = [
  { key: 'ticketNumber', header: 'Ticket', render: r => <TicketCell row={r} /> },
  { key: 'requesterName', header: 'Requested by' },
  { key: 'reasonLabel', header: 'Reason' },
  { key: 'approvedOn', header: 'Approved', render: r => <span className="whitespace-nowrap">{r.approvedOn}</span> },
  { key: 'why', header: 'Why a verdict', render: r => <Badge variant="outline">{r.why}</Badge> },
]

const contestColumns: Array<TableColumn<ContestRow>> = [
  { key: 'ticketNumber', header: 'Ticket', render: r => <TicketCell row={r} /> },
  { key: 'requesterName', header: 'Contested by' },
  { key: 'reasonLabel', header: 'Reason' },
  { key: 'contestedOn', header: 'Contested', render: r => <span className="whitespace-nowrap">{r.contestedOn}</span> },
]

export function PendingTable({ rows }: { rows: PendingRow[] }) {
  const router = useRouter()
  return (
    <Table
      columns={pendingColumns}
      rows={rows}
      onRowClick={r => { if (r.canDecide) router.push(`/review/${r.id}`) }}
      empty={
        <EmptyState title="No requests waiting" icon="list-checks" titleAs="h3">
          New L2 requests show up here and in the bell.
        </EmptyState>
      }
    />
  )
}

export function VerdictTable({ rows }: { rows: VerdictRow[] }) {
  const router = useRouter()
  return (
    <Table
      columns={verdictColumns}
      rows={rows}
      density="compact"
      onRowClick={r => { if (r.canDecide) router.push(`/review/${r.id}`) }}
      empty={<p className="body-sm" style={muted}>No approved request needs a verdict.</p>}
    />
  )
}

export function ContestTable({ rows }: { rows: ContestRow[] }) {
  const router = useRouter()
  return (
    <Table
      columns={contestColumns}
      rows={rows}
      density="compact"
      onRowClick={r => { if (r.canDecide) router.push(`/review/${r.id}`) }}
      empty={<p className="body-sm" style={muted}>No contest is waiting.</p>}
    />
  )
}
