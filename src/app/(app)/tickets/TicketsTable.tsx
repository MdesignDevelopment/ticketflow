'use client'

import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { EmptyState, Link, Pagination, Table, type TableColumn } from '@mdesign-solutions/ui'
import LinkButton from '@/components/ui/LinkButton'
import { EngineerCell, PartnerCell, PopZoneCell, StartDateCell, StatusCell, UrgencyCell } from './InlineCells'

export interface TicketRow {
  id: string
  ticketNumber: string
  description: string | null
  /** The owner. */
  engineerId: string
  engineerName: string
  /** Engineers working on it besides the owner. */
  coEngineers: { name: string }[]
  /** The owner asked for help. */
  helpRequested: boolean
  designPartner: string
  subcontractor: string
  /** Comma + space joined, as stored ("A, B"). */
  popZone: string
  status: string
  urgency: string
  canUserSolve: string
  /** 'yyyy-mm-dd' (UTC date of startDate). */
  startDateIso: string
  issueTopic: string | null
  /** ISO string. */
  actualEnd: string | null
  documentationStatus: string
  onHoldReason: string | null
  escalationReason: string | null
  reopenCount: number
  /** ISO end of the reopen window when the ticket can be reopened now, else null. */
  reopenUntil: string | null
}

/** Builds /tickets?… from the current params (empty values dropped), with overrides. */
function ticketsHref(params: Record<string, string>, overrides: Record<string, string>) {
  const merged = Object.fromEntries(
    Object.entries({ ...params, ...overrides }).filter(([, v]) => v),
  ) as Record<string, string>
  return `/tickets?${new URLSearchParams(merged)}`
}

export default function TicketsTable({
  rows,
  issueTopics,
  engineers,
  partners,
  popZones,
  params,
  page,
  totalPages,
  total,
  perPage,
  clearHref,
}: {
  rows: TicketRow[]
  issueTopics: string[]
  /** `away`: on leave or on a project today, so not assignable. */
  engineers: { id: string; name: string; away: string | null }[]
  partners: string[]
  popZones: string[]
  /** The current URL query params (string values only). */
  params: Record<string, string>
  page: number
  totalPages: number
  total: number
  perPage: number
  /** Where "Clear filters" goes; set only when a search or filter is active. */
  clearHref?: string
}) {
  const router = useRouter()

  // Same rules as before: the active column is `sort` (default startDate), default direction desc.
  const sortKey = params.sort ?? 'startDate'
  const sortDir: 'asc' | 'desc' = params.dir === 'asc' ? 'asc' : 'desc'

  function onSort({ key }: { key: string }) {
    const isActive = sortKey === key
    const nextDir = isActive && params.dir !== 'asc' ? 'asc' : 'desc'
    router.push(ticketsHref(params, { sort: key, dir: nextDir, page: '1' }))
  }

  const columns: TableColumn<TicketRow>[] = [
    {
      key: 'ticketNumber',
      header: 'Ticket',
      sortable: true,
      render: t => (
        <Link asChild variant="standalone">
          <NextLink href={`/tickets/${t.id}`} className="font-mono">{t.ticketNumber}</NextLink>
        </Link>
      ),
    },
    { key: 'engineer', header: 'Engineers', render: t => <EngineerCell row={t} engineers={engineers} /> },
    { key: 'status', header: 'Status', sortable: true, render: t => <StatusCell row={t} issueTopics={issueTopics} /> },
    { key: 'urgency', header: 'Urgency', sortable: true, render: t => <UrgencyCell row={t} /> },
    { key: 'popZone', header: 'Pop zone', render: t => <PopZoneCell row={t} popZones={popZones} /> },
    { key: 'designPartner', header: 'Partner', render: t => <PartnerCell row={t} partners={partners} /> },
    { key: 'startDate', header: 'Start date', sortable: true, render: t => <StartDateCell row={t} /> },
    {
      key: 'description',
      header: 'Description',
      render: t => t.description
        ? <span className="body-sm block truncate max-w-[280px]" style={{ color: 'var(--ink-muted)' }} title={t.description}>{t.description}</span>
        : null,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <Table
        columns={columns}
        rows={rows}
        sort={{ key: sortKey, direction: sortDir }}
        onSort={onSort}
        empty={
          <EmptyState
            title="No tickets found"
            pattern={false}
            action={clearHref ? <LinkButton href={clearHref} variant="secondary">Clear filters</LinkButton> : undefined}
          >
            {clearHref ? 'No ticket matches this search or these filters.' : 'There are no tickets to show yet.'}
          </EmptyState>
        }
      />

      {totalPages > 1 && (
        <Pagination
          page={page}
          pageCount={totalPages}
          total={total}
          pageSize={perPage}
          onChange={p => router.push(ticketsHref(params, { page: String(p) }))}
        />
      )}
    </div>
  )
}
