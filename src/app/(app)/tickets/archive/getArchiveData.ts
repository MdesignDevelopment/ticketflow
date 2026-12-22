import { prisma } from '@/lib/prisma'
import { formatDate } from '@/lib/utils'
import type { ArchivedTicketRow } from './ArchiveTable'

/** All archived tickets, most recently archived first, as rows for the Archive tab. */
export async function getArchiveData(): Promise<ArchivedTicketRow[]> {
  const tickets = await prisma.ticket.findMany({
    where: { archivedAt: { not: null } },
    orderBy: { archivedAt: 'desc' },
    select: {
      id: true, ticketNumber: true, startDate: true, archivedAt: true,
      designPartner: true, issueTopic: true, status: true, urgency: true,
      engineer: { select: { name: true } },
    },
  })

  return tickets.map(t => ({
    id: t.id,
    ticketNumber: t.ticketNumber,
    designPartner: t.designPartner,
    issueTopic: t.issueTopic ?? null,
    status: t.status,
    engineerName: t.engineer.name,
    startDate: formatDate(t.startDate),
    archivedAt: formatDate(t.archivedAt!),
  }))
}
