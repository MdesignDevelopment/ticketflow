import { prisma } from '@/lib/prisma'
import { Prisma } from '@prisma/client'
import { auth } from '@/lib/auth'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { Alert } from '@mdesign-solutions/ui'
import PageHeader from '@/components/ui/PageHeader'
import NewTicketButton from '@/components/tickets/NewTicketButton'
import { TICKET_STATUS_OPTIONS, URGENCY_OPTIONS } from '@/components/ui/TicketPills'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'
import { reopenUntilIso } from '@/lib/reopen-window'
import TicketsFilterSaver from './TicketsFilterSaver'
import TicketsToolbar, { type FilterField } from './TicketsToolbar'
import TicketsTable, { type TicketRow } from './TicketsTable'
import CorrectionFilters, { type CorrectionFilter } from './CorrectionFilters'
import TicketsViewBar from './TicketsViewBar'
import HistoryView, { getHistoryData } from './history/HistoryView'
import ArchiveTable from './archive/ArchiveTable'
import { getArchiveData } from './archive/getArchiveData'
import DailyOpsTab from './daily/DailyOpsTab'
import { getDailyOpsData } from './daily/getDailyOpsData'
import { withAway } from '@/lib/availability.server'

/** 'a,b' -> ['a','b'] (a multi-value filter param). */
const list = (v?: string) => (v ?? '').split(',').map(s => s.trim()).filter(Boolean)

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; from?: string; to?: string; engineer?: string; q?: string; status?: string; partner?: string; urgency?: string; canUserSolve?: string; engineerFilter?: string; subcontractor?: string; popZone?: string; startDate?: string; partnerUnknown?: string; invalidCombo?: string; mine?: string; ids?: string; sort?: string; dir?: string; page?: string }>
}) {
  const params = await searchParams
  const session = await auth()
  const engineerId = (session?.user as any)?.id
  const userRole = (session?.user as any)?.role
  const isAdmin = userRole === 'ADMIN'
  const active = params.view === 'history' || params.view === 'archive' ? params.view
    : params.view === 'daily' && isAdmin ? 'daily' : 'tickets'

  // Daily operations (admins only, first tab): what needs action today and who has room.
  if (active === 'daily') {
    const data = await getDailyOpsData().catch(err => { console.error('Daily operations failed to load', err); return null })
    return (
      <div className="tf-page">
        <PageHeader
          title="Tickets"
          description="What needs action today, and who has room for the next ticket."
          actions={<NewTicketButton variant="primary" iconStart="plus">New ticket</NewTicketButton>}
        />
        <TicketsViewBar active="daily" isAdmin>
          {data
            ? <DailyOpsTab data={data} />
            : (
              <Alert tone="danger" title="Daily operations could not be loaded">
                The data didn&apos;t load. The other tabs still work. Reload the page to try again.
              </Alert>
            )}
        </TicketsViewBar>
      </div>
    )
  }

  if (active === 'archive') {
    const rows = await getArchiveData()
    return (
      <div className="tf-page">
        <PageHeader
          title="Tickets"
          description={`${rows.length} archived ticket${rows.length !== 1 ? 's' : ''}. Restore a ticket to return it to the active list, or permanently delete it (admin only).`}
          actions={<NewTicketButton variant="primary" iconStart="plus">New ticket</NewTicketButton>}
        />
        <TicketsViewBar active="archive" isAdmin={isAdmin}>
          <ArchiveTable rows={rows} isAdmin={isAdmin} />
        </TicketsViewBar>
      </div>
    )
  }

  if (active === 'history') {
    if (userRole !== 'ADMIN' && userRole !== 'ENGINEER') redirect('/dashboard')
    const data = await getHistoryData(params, isAdmin)
    return (
      <div className="tf-page">
        <PageHeader
          title="Tickets"
          description={`${data.total} change${data.total !== 1 ? 's' : ''}${data.hasFilter ? ' match the filters' : ' made to tickets'}`}
          actions={<NewTicketButton variant="primary" iconStart="plus">New ticket</NewTicketButton>}
        />
        <TicketsViewBar active="history" isAdmin={isAdmin}>
          <HistoryView data={data} params={params} isAdmin={isAdmin} />
        </TicketsViewBar>
      </div>
    )
  }

  // If engineer and no engineerFilter set, default to their own tickets
  // 'all' = explicit "show all engineers"; undefined/absent = default to own for engineers
  const effectiveEngineerId = params.engineerFilter === 'all'
    ? undefined
    : (!isAdmin && !params.engineerFilter)
      ? engineerId
      : params.engineerFilter || undefined

  const page = parseInt(params.page ?? '1')
  const perPage = 30
  const skip = (page - 1) * perPage

  const base = { isValidTicket: true, archivedAt: null }
  const myBase = isAdmin ? base : { ...base, engineerId }
  // When a correction filter is active and user is engineer, scope to their own tickets
  const correctionActive = !!(params.canUserSolve || params.partnerUnknown || params.invalidCombo)
  const where: any = { ...base, ...(correctionActive && !isAdmin && params.mine === '1' ? { engineerId } : {}) }
  if (params.q) {
    where.OR = [
      { ticketNumber: { contains: params.q, mode: 'insensitive' } },
      { description: { contains: params.q, mode: 'insensitive' } },
      { designPartner: { contains: params.q, mode: 'insensitive' } },
      { popZone: { contains: params.q, mode: 'insensitive' } },
    ]
  }
  // ids=a,b,c (max 300, alphanumeric): a drill-down list. Ignored when malformed.
  const idList = list(params.ids)
  const idsFilter = idList.length > 0 && idList.length <= 300 && idList.every(i => /^[a-z0-9]+$/i.test(i)) ? idList : undefined
  if (idsFilter) where.id = { in: idsFilter }
  const inList = (v?: string) => { const l = list(v); return l.length ? { in: l } : undefined }
  const statusIn = inList(params.status); if (statusIn) where.status = statusIn
  const partnerIn = inList(params.partner); if (partnerIn) where.designPartner = partnerIn
  const urgencyIn = inList(params.urgency); if (urgencyIn) where.urgency = urgencyIn
  const solveIn = inList(params.canUserSolve); if (solveIn) where.canUserSolve = solveIn
  const subcontractorIn = inList(params.subcontractor); if (subcontractorIn) where.subcontractor = subcontractorIn
  // Under AND so these combine with the search's where.OR instead of replacing it.
  const and: Prisma.TicketWhereInput[] = []
  // An engineer's tickets are the ones they own and the ones they help on as a co-engineer.
  const engineerIn = inList(effectiveEngineerId)
  if (engineerIn) and.push({ OR: [{ engineerId: engineerIn }, { coEngineers: { some: { id: engineerIn } } }] })
  if (params.partnerUnknown) and.push({ OR: [{ designPartner: 'Unknown' }, { subcontractor: 'Unknown' }] })
  // startDate=<from>,<to> (each yyyy-mm-dd or empty). Stored as UTC midnight; `to` is inclusive.
  const [fromRaw, toRaw] = (params.startDate ?? '').split(',')
  const ymd = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && !Number.isNaN(Date.parse(v.trim() + 'T00:00:00Z')) ? v.trim() : undefined)
  const fromYmd = ymd(fromRaw)
  const toYmdStr = ymd(toRaw)
  if (fromYmd || toYmdStr) {
    const dayAfter = toYmdStr ? new Date(new Date(toYmdStr + 'T00:00:00Z').getTime() + 86400000) : undefined
    where.startDate = {
      ...(fromYmd ? { gte: new Date(fromYmd + 'T00:00:00Z') } : {}),
      ...(dayAfter ? { lt: dayAfter } : {}),
    }
  }
  // popZone is stored as "A, B, C": match whole zone names only ("Z1" must not match "Z14").
  const zones = list(params.popZone)
  if (zones.length) {
    and.push({
      OR: zones.flatMap(z => [
        { popZone: z },
        { popZone: { startsWith: `${z}, ` } },
        { popZone: { endsWith: `, ${z}` } },
        { popZone: { contains: `, ${z}, ` } },
      ]),
    })
  }
  if (and.length) where.AND = and

  const INVALID_COMBO_CONDITION = Prisma.sql`
    LOWER(subcontractor) IN ('unit-t','jacops','equans','cas-vos','ptm','zte','denys','apk','constructel','fyber49','besix','hubicon','a-net','circet')
    AND NOT (
      (LOWER(subcontractor) = 'unit-t'       AND LOWER("designPartner") IN ('unit-t','yungo','esc','byon'))
      OR (LOWER(subcontractor) = 'jacops'    AND LOWER("designPartner") IN ('jacops','cyient','keen wise'))
      OR (LOWER(subcontractor) = 'equans'    AND LOWER("designPartner") = 'equans')
      OR (LOWER(subcontractor) = 'cas-vos'   AND LOWER("designPartner") IN ('cas-vos','heta','keen wise'))
      OR (LOWER(subcontractor) = 'ptm'       AND LOWER("designPartner") IN ('ptm', 'fyber49'))
      OR (LOWER(subcontractor) = 'zte'       AND LOWER("designPartner") IN ('zte','alphatelecom','wkf'))
      OR (LOWER(subcontractor) = 'denys'     AND LOWER("designPartner") IN ('denys','wkf'))
      OR (LOWER(subcontractor) = 'apk'       AND LOWER("designPartner") = 'apk')
      OR (LOWER(subcontractor) = 'constructel' AND LOWER("designPartner") IN ('constructel','visabeira'))
      OR (LOWER(subcontractor) = 'fyber49'   AND LOWER("designPartner") = 'fyber49')
      OR (LOWER(subcontractor) = 'besix'     AND LOWER("designPartner") IN ('besix','wkf','fifthnet'))
      OR (LOWER(subcontractor) = 'hubicon'   AND LOWER("designPartner") IN ('hubicon','wkf'))
      OR (LOWER(subcontractor) = 'a-net'     AND LOWER("designPartner") = 'a-net')
      OR (LOWER(subcontractor) = 'circet'    AND LOWER("designPartner") IN ('circet','keen wise','heta'))
    )
  `

  if (params.invalidCombo === '1') {
    const engineerScope = (!isAdmin && params.mine === '1' && engineerId)
      ? Prisma.sql`AND "engineerId" = ${engineerId}`
      : Prisma.sql``
    const invalidIds = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Ticket"
      WHERE "isValidTicket" = true AND "archivedAt" IS NULL
      ${engineerScope}
      AND ${INVALID_COMBO_CONDITION}
    `
    const invalidSet = invalidIds.map(r => r.id)
    const allowed = idsFilter ? invalidSet.filter(i => idsFilter.includes(i)) : invalidSet
    where.id = { in: allowed.length > 0 ? allowed : [''] }
  }

  const [tickets, total, partners, issueTopics, engineers, subcontractors, assignableUsers, partnerList, popZoneList, canFixUnknown, partnerUnknown, invalidComboCountRaw] = await Promise.all([
    prisma.ticket.findMany({
      where,
      include: { engineer: { select: { name: true } }, coEngineers: { select: { name: true }, orderBy: { name: 'asc' } } },
      orderBy: (() => {
        const dir = params.dir === 'asc' ? 'asc' as const : 'desc' as const
        // Enums sort in declared order (urgency NOT_SPECIFIED→HIGH, status workflow order);
        // newest start date breaks ties so pages stay stable.
        if (params.sort === 'ticketNumber') return [{ ticketNumber: dir }]
        if (params.sort === 'urgency') return [{ urgency: dir }, { startDate: 'desc' as const }, { id: 'asc' as const }]
        if (params.sort === 'status') return [{ status: dir }, { startDate: 'desc' as const }, { id: 'asc' as const }]
        return [{ startDate: dir }, { id: 'asc' as const }]
      })(),
      skip,
      take: perPage,
    }),
    prisma.ticket.count({ where }),
    prisma.ticket.groupBy({ by: ['designPartner'], _count: true, orderBy: { _count: { designPartner: 'desc' } } }),
    prisma.issueTopic.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
    prisma.user.findMany({ where: { active: true, role: 'ENGINEER' }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    prisma.ticket.groupBy({ by: ['subcontractor'], where: { isValidTicket: true, archivedAt: null, subcontractor: { not: '' } }, _count: true, orderBy: { _count: { subcontractor: 'desc' } } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    prisma.partner.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
    prisma.popZone.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
    prisma.ticket.count({ where: { ...myBase, canUserSolve: 'UNKNOWN' } }),
    prisma.ticket.count({ where: { ...myBase, OR: [{ designPartner: 'Unknown' }, { subcontractor: 'Unknown' }] } }),
    prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count FROM "Ticket"
      WHERE "isValidTicket" = true AND "archivedAt" IS NULL
      ${isAdmin ? Prisma.sql`` : Prisma.sql`AND "engineerId" = ${engineerId}`}
      AND ${INVALID_COMBO_CONDITION}
    `,
  ])

  const invalidComboCount = Number(invalidComboCountRaw[0]?.count ?? 0)
  const totalPages = Math.ceil(total / perPage)

  // Plain string params for the client table (sort and page links keep every non-empty param).
  const urlParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => typeof v === 'string' && v),
  ) as Record<string, string>

  const filterFields: FilterField[] = [
    { key: 'status', label: 'Status', options: TICKET_STATUS_OPTIONS },
    { key: 'partner', label: 'Partner', options: partners.map(p => ({ value: p.designPartner, label: p.designPartner })).sort((a, b) => a.label.localeCompare(b.label)) },
    { key: 'subcontractor', label: 'Subcontractor', options: subcontractors.map(s => ({ value: s.subcontractor, label: s.subcontractor })).sort((a, b) => a.label.localeCompare(b.label)) },
    { key: 'popZone', label: 'Pop zone', options: popZoneList.map(z => ({ value: z.name, label: z.name })) },
    { key: 'urgency', label: 'Urgency', options: URGENCY_OPTIONS.filter(u => u.value !== 'NOT_SPECIFIED') },
    {
      key: 'canUserSolve', label: 'Can user solve',
      options: [{ value: 'YES', label: 'Yes' }, { value: 'NO', label: 'No' }, { value: 'PARTIALLY', label: 'Partially' }, { value: 'UNKNOWN', label: 'Unknown' }],
    },
    { key: 'engineerFilter', label: 'Engineer', options: engineers.map(e => ({ value: e.id, label: e.name })) },
    { key: 'startDate', label: 'Start date', type: 'dateRange', options: [] },
  ]

  // "Clear all" target (same as the toolbar's): admins see everything, engineers their own tickets.
  const keepSort = new URLSearchParams(Object.fromEntries(
    Object.entries({ sort: params.sort, dir: params.dir, ...(!isAdmin ? { engineerFilter: engineerId } : {}) }).filter(([, v]) => v),
  ) as Record<string, string>).toString()
  const clearHref = keepSort ? `/tickets?${keepSort}` : '/tickets'
  const isFiltered = !!(params.q || params.status || params.partner || params.subcontractor || params.urgency || params.popZone || params.startDate ||
    params.canUserSolve || params.partnerUnknown || params.invalidCombo || idsFilter ||
    (isAdmin ? effectiveEngineerId : effectiveEngineerId !== engineerId))

  const { reopenWindowDays } = await getDashboardSettings()
  const now = new Date()
  const rows: TicketRow[] = tickets.map(t => ({
    id: t.id,
    ticketNumber: t.ticketNumber,
    description: t.description ?? null,
    engineerId: t.engineerId,
    engineerName: t.engineer.name,
    coEngineers: t.coEngineers,
    helpRequested: !!t.helpRequestedAt,
    designPartner: t.designPartner,
    subcontractor: t.subcontractor,
    popZone: t.popZone,
    status: t.status,
    urgency: t.urgency,
    canUserSolve: t.canUserSolve,
    startDateIso: t.startDate.toISOString().slice(0, 10),
    issueTopic: t.issueTopic ?? null,
    actualEnd: t.actualEnd ? t.actualEnd.toISOString() : null,
    documentationStatus: t.documentationStatus,
    onHoldReason: t.onHoldReason ?? null,
    escalationReason: t.escalationReason ?? null,
    reopenCount: t.reopenCount,
    reopenUntil: reopenUntilIso(t, now, reopenWindowDays),
  }))

  const correctionFilters: CorrectionFilter[] = []
  if (canFixUnknown > 0) correctionFilters.push({
    label: `Can fix: Unknown (${canFixUnknown.toLocaleString()})`,
    href: '/tickets?canUserSolve=UNKNOWN&mine=1',
    active: params.canUserSolve === 'UNKNOWN' && params.mine === '1',
  })
  if (partnerUnknown > 0) correctionFilters.push({
    label: `Partner / Subcontractor: Unknown (${partnerUnknown.toLocaleString()})`,
    href: '/tickets?partnerUnknown=1&mine=1',
    active: params.partnerUnknown === '1' && params.mine === '1',
  })
  if (invalidComboCount > 0) correctionFilters.push({
    label: `Invalid subco/partner combo (${invalidComboCount.toLocaleString()})`,
    href: '/tickets?invalidCombo=1&mine=1',
    active: params.invalidCombo === '1' && params.mine === '1',
  })

  return (
    <div className="tf-page">
      <PageHeader
        title="Tickets"
        description={`${total.toLocaleString()} tickets total`}
        actions={<NewTicketButton variant="primary" iconStart="plus">New ticket</NewTicketButton>}
      />

      <TicketsViewBar active="tickets" isAdmin={isAdmin}>
        {/* Data quality quick-filters */}
        {correctionFilters.length > 0 && (
          <Alert tone="warning" title="Needs correction" className="tf-correction-alert">
            <CorrectionFilters filters={correctionFilters} />
          </Alert>
        )}

        <TicketsToolbar
          fields={filterFields}
          params={urlParams}
          isAdmin={isAdmin}
          ownEngineerId={engineerId}
          effectiveEngineerId={effectiveEngineerId}
        />

        <TicketsTable
          rows={rows}
          issueTopics={issueTopics.map(i => i.name)}
          engineers={await withAway(assignableUsers, engineerId)}
          partners={partnerList.map(p => p.name)}
          popZones={popZoneList.map(z => z.name)}
          clearHref={isFiltered ? clearHref : undefined}
          params={urlParams}
          page={page}
          totalPages={totalPages}
          total={total}
          perPage={perPage}
        />
      </TicketsViewBar>

      <Suspense fallback={null}>
        <TicketsFilterSaver isAdmin={isAdmin} engineerId={engineerId} />
      </Suspense>
    </div>
  )
}
