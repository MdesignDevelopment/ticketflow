import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { Button, Card, DatePicker, Select, TextField } from '@mdesign-solutions/ui'
import LinkButton from '@/components/ui/LinkButton'
import { statusLabel } from '@/components/ui/TicketPills'
import { onHoldReasonLabel } from '@/lib/on-hold-reasons'
import HistoryTable, { type HistoryRow } from './HistoryTable'

const FIELD_LABELS: Record<string, string> = {
  status:       'Status',
  engineerId:   'Owner',
  coEngineers:  'Co-engineers',
  helpRequestedAt: 'Help requested',
  solvedById:   'Solved by',
  designPartner:'Design Partner',
  subcontractor:'Subcontractor',
  actualEnd:    'Actual End Date',
  estimatedEnd: 'Estimated End Date',
  archivedAt:   'Archived',
  startDate:    'Start Date',
  category:     'Category',
  ticketNumber: 'Ticket Number',
  onHoldReason: 'On-hold reason',
  lastReminderAt: 'Reminder sent',
}

const VALUE_MAP: Record<string, Record<string, string>> = {
  category: { CATEGORY_1: 'Category 1', CATEGORY_2: 'Category 2', CATEGORY_3: 'Category 3' },
}

function fmtValue(field: string, raw: string | null, engineerMap: Record<string, string>): string {
  if (raw == null || raw === '') return '—'
  if (field === 'engineerId' || field === 'solvedById') return engineerMap[raw] ?? raw
  if (field === 'coEngineers') return raw.split(',').map(id => engineerMap[id] ?? id).join(', ')
  if (field === 'status') return statusLabel(raw)
  if (field === 'onHoldReason') return onHoldReasonLabel(raw)
  if (VALUE_MAP[field]?.[raw]) return VALUE_MAP[field][raw]
  if (field === 'actualEnd' || field === 'estimatedEnd' || field === 'archivedAt') {
    try { return new Date(raw).toLocaleDateString('en-GB') } catch { return raw }
  }
  if (field === 'lastReminderAt' || field === 'helpRequestedAt') {
    try { return fmtDateTime(new Date(raw)) } catch { return raw }
  }
  return raw
}

function fmtDateTime(d: Date) {
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** yyyy-mm-dd from the URL → a Date for the DatePicker (noon, so no time zone moves it to another day). */
function dateParam(value?: string): Date | null {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
}

export type HistoryParams = { q?: string; from?: string; to?: string; engineer?: string; page?: string }

export async function getHistoryData(params: HistoryParams, isAdmin: boolean) {
  const page = Math.max(1, parseInt(params.page ?? '1') || 1)
  const perPage = 40
  const skip = (page - 1) * perPage

  const where: Prisma.TicketHistoryWhereInput = {}
  if (params.q) where.ticket = { ticketNumber: { contains: params.q, mode: 'insensitive' } }
  if (params.from) where.createdAt = { ...(where.createdAt as Prisma.DateTimeFilter), gte: new Date(params.from) }
  if (params.to) where.createdAt = { ...(where.createdAt as Prisma.DateTimeFilter), lte: new Date(params.to + 'T23:59:59') }
  if (params.engineer && isAdmin) where.userId = params.engineer

  const [rows, total, engineers] = await Promise.all([
    prisma.ticketHistory.findMany({
      where,
      include: {
        ticket: { select: { id: true, ticketNumber: true } },
        user:   { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: perPage,
    }),
    prisma.ticketHistory.count({ where }),
    isAdmin
      ? prisma.user.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } })
      : [],
  ])

  // Build engineer lookup for resolving engineerId old/new values
  const allUsers = await prisma.user.findMany({ select: { id: true, name: true } })
  const engineerMap = Object.fromEntries(allUsers.map(u => [u.id, u.name]))

  const totalPages = Math.ceil(total / perPage)
  const hasFilter = !!(params.q || params.from || params.to || params.engineer)

  const query = {
    ...(Object.fromEntries(
      Object.entries(params).filter(([, v]) => typeof v === 'string' && v),
    ) as Record<string, string>),
    view: 'history',
  }

  const tableRows: HistoryRow[] = rows.map(r => ({
    id: r.id,
    date: fmtDateTime(r.createdAt),
    ticketId: r.ticket.id,
    ticketNumber: r.ticket.ticketNumber,
    changedBy: r.user?.name ?? '—',
    field: r.field,
    fieldLabel: FIELD_LABELS[r.field] ?? r.field,
    oldRaw: r.oldValue,
    newRaw: r.newValue,
    oldText: fmtValue(r.field, r.oldValue, engineerMap),
    newText: fmtValue(r.field, r.newValue, engineerMap),
  }))

  return { tableRows, total, totalPages, engineers, hasFilter, page, perPage, query }
}

export type HistoryData = Awaited<ReturnType<typeof getHistoryData>>

export default function HistoryView({
  data,
  params,
  isAdmin,
}: {
  data: HistoryData
  params: HistoryParams
  isAdmin: boolean
}) {
  const { tableRows, total, totalPages, engineers, hasFilter, page, perPage, query } = data
  return (
    <>
      <Card>
        <form method="GET" action="/tickets" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="view" value="history" />
          <div className="w-full sm:w-48">
            <TextField name="q" label="Ticket number" icon="search" defaultValue={params.q} placeholder="Ticket number…" size="sm" />
          </div>
          <div className="w-full sm:w-44">
            <DatePicker name="from" label="From" defaultValue={dateParam(params.from)} locale="en-GB" size="sm" />
          </div>
          <div className="w-full sm:w-44">
            <DatePicker name="to" label="To" defaultValue={dateParam(params.to)} locale="en-GB" size="sm" />
          </div>
          {isAdmin && (
            <div className="w-full sm:w-52">
              <Select
                name="engineer"
                label="Engineer"
                size="sm"
                defaultValue={params.engineer ?? ''}
                options={[{ value: '', label: 'All engineers' }, ...engineers.map(e => ({ value: e.id, label: e.name }))]}
              />
            </div>
          )}
          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" size="sm" iconStart="filter">Filter</Button>
            {hasFilter && (
              <LinkButton href="/tickets?view=history" variant="ghost" size="sm">Clear</LinkButton>
            )}
          </div>
        </form>
      </Card>

      <HistoryTable
        rows={tableRows}
        page={page}
        totalPages={totalPages}
        total={total}
        perPage={perPage}
        query={query}
      />
    </>
  )
}

export { HistoryView }
