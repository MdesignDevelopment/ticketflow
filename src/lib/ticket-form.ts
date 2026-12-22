import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { withAway } from '@/lib/availability.server'

/**
 * Everything the "new ticket" form needs: choices for its fields and the defaults for the signed-in
 * user. Loaded server-side by /tickets/new and by GET /api/tickets/form-options (for the dialog).
 */
export interface TicketFormOptions {
  /** Next free number for `engineerId` ("#<prefix><4 digits>"), or "#000001" without a prefix. */
  defaultTicketNumber: string
  /** The signed-in user: default engineer of a new ticket. */
  engineerId: string
  /** `away`: why the engineer can't be assigned today (leave, project), or null. */
  engineers: { id: string; name: string; engineerPrefix: number | null; away: string | null }[]
  partners: string[]
  popZones: string[]
  issueTopics: string[]
  solutionTopics: string[]
  documentations: { id: string; title: string; section: string | null }[]
}

/** Next free ticket number for an engineer (same rule as GET /api/tickets/next-number). */
export async function nextTicketNumber(engineerPrefix: number | null | undefined): Promise<string> {
  if (!engineerPrefix) return '#000001'
  const prefix = `#${engineerPrefix}`
  const pos = Prisma.raw(String(prefix.length + 1))
  const result = await prisma.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(SUBSTRING("ticketNumber" FROM ${pos}) AS INTEGER)) as max
    FROM "Ticket"
    WHERE "ticketNumber" LIKE ${prefix + '%'}
    AND "ticketNumber" ~ ${'^' + prefix.replace('#', '\\#') + '[0-9]+$'}
  `
  const max = result[0]?.max ?? 0
  return `${prefix}${String(max + 1).padStart(4, '0')}`
}

export async function getTicketFormOptions(userId: string): Promise<TicketFormOptions> {
  const [documentations, partners, popZones, issueTopics, solutionTopics, engineers] = await Promise.all([
    prisma.documentation.findMany({ orderBy: [{ section: 'asc' }, { order: 'asc' }], select: { id: true, title: true, section: true } }),
    prisma.partner.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
    prisma.popZone.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
    prisma.issueTopic.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
    prisma.solutionTopic.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, engineerPrefix: true } }),
  ])
  const me = engineers.find(e => e.id === userId)
  return {
    defaultTicketNumber: await nextTicketNumber(me?.engineerPrefix),
    engineerId: userId,
    engineers: await withAway(engineers, userId),
    partners: partners.map(p => p.name),
    popZones: popZones.map(p => p.name),
    issueTopics: issueTopics.map(t => t.name),
    solutionTopics: solutionTopics.map(t => t.name),
    documentations,
  }
}
