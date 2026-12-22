'use client'

import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { Badge, Link, Pagination, Table, type TableColumn } from '@mdesign-solutions/ui'
import { OnHoldReasonPill, TicketStatusPill } from '@/components/ui/TicketPills'

export type HistoryRow = {
  id: string
  /** Already formatted on the server. */
  date: string
  ticketId: string
  ticketNumber: string
  changedBy: string
  field: string
  fieldLabel: string
  /** Raw stored values (for status pills) and their display text. */
  oldRaw: string | null
  newRaw: string | null
  oldText: string
  newText: string
}

function Value({ field, raw, text, muted }: { field: string; raw: string | null; text: string; muted?: boolean }) {
  if (field === 'status' && raw) return <TicketStatusPill status={raw} />
  if (field === 'onHoldReason' && raw) return <OnHoldReasonPill reason={raw} />
  return (
    <span className="block max-w-[160px] truncate" title={text} style={{ color: muted ? 'var(--ink-muted)' : 'var(--ink)' }}>
      {text}
    </span>
  )
}

const columns: Array<TableColumn<HistoryRow>> = [
  {
    key: 'date',
    header: 'Date',
    render: r => <span className="whitespace-nowrap" style={{ color: 'var(--ink-muted)' }}>{r.date}</span>,
  },
  {
    key: 'ticket',
    header: 'Ticket',
    render: r => (
      <Link asChild variant="standalone">
        <NextLink href={`/tickets/${r.ticketId}`} className="font-mono whitespace-nowrap">{r.ticketNumber}</NextLink>
      </Link>
    ),
  },
  { key: 'changedBy', header: 'Changed by', render: r => <span className="whitespace-nowrap">{r.changedBy}</span> },
  { key: 'field', header: 'Field', render: r => <Badge>{r.fieldLabel}</Badge> },
  { key: 'from', header: 'From', render: r => <Value field={r.field} raw={r.oldRaw} text={r.oldText} muted /> },
  { key: 'to', header: 'To', render: r => <Value field={r.field} raw={r.newRaw} text={r.newText} /> },
]

export default function HistoryTable({
  rows,
  page,
  totalPages,
  total,
  perPage,
  query,
}: {
  rows: HistoryRow[]
  page: number
  totalPages: number
  total: number
  perPage: number
  /** The current search params (without empty values), kept when moving between pages. */
  query: Record<string, string>
}) {
  const router = useRouter()

  const goTo = (next: number) => {
    const p = new URLSearchParams(
      Object.entries({ ...query, page: String(next) }).filter(([, v]) => v) as [string, string][]
    )
    router.push(`/tickets?${p}`)
  }

  return (
    <div className="flex flex-col gap-4">
      <Table columns={columns} rows={rows} density="compact" empty="No history found." />
      {totalPages > 1 && (
        <Pagination page={page} pageCount={totalPages} total={total} pageSize={perPage} onChange={goTo} />
      )}
    </div>
  )
}
