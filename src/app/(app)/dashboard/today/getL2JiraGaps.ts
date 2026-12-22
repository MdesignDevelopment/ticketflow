import { prisma } from '@/lib/prisma'
import { jiraUrl } from '@/lib/jira-link'

export interface JiraGapTicket {
  id: string
  ticketNumber: string
  partner: string
  topic: string | null
  owner: string
  /** ISO instant the ticket was received. */
  receivedAt: string
}

/**
 * Tickets at L2 (ESCALATED_TO_L2) whose description has no Jira (atlassian.net) link, oldest received first, and the ids
 * of those that do have one. With `ownerId`, only that engineer's tickets.
 */
export async function getL2JiraGaps(opts: { ownerId?: string } = {}): Promise<{ missing: JiraGapTicket[]; linkedIds: string[] }> {
  const rows = await prisma.ticket.findMany({
    where: { isValidTicket: true, archivedAt: null, status: 'ESCALATED_TO_L2', ...(opts.ownerId ? { engineerId: opts.ownerId } : {}) },
    select: {
      id: true, ticketNumber: true, designPartner: true, issueTopic: true, description: true,
      receivedAt: true, createdAt: true, engineer: { select: { name: true } },
    },
  })
  const missing: Array<JiraGapTicket & { _t: number }> = []
  const linkedIds: string[] = []
  for (const r of rows) {
    if (jiraUrl(r.description)) { linkedIds.push(r.id); continue }
    const received = r.receivedAt ?? r.createdAt
    const topic = r.issueTopic?.trim()
    missing.push({
      id: r.id, ticketNumber: r.ticketNumber, partner: r.designPartner, topic: topic ? topic : null,
      owner: r.engineer?.name ?? '', receivedAt: received.toISOString(), _t: received.getTime(),
    })
  }
  missing.sort((a, b) => a._t - b._t || a.ticketNumber.localeCompare(b.ticketNumber))
  return { missing: missing.map(({ _t, ...m }) => { void _t; return m }), linkedIds }
}
