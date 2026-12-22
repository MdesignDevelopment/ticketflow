import { prisma } from '@/lib/prisma'
import { brusselsYmd } from '@/lib/time-frames'
import type { GeneralData } from './types'
import { buildGeneralData, type GeneralRow } from './build'
import { getDashboardSettings } from '@/lib/dashboard-settings.server'

/**
 * The General tab's data: monthly flows over the whole history (the comparison and the forecast need them),
 * and where the tickets received in [from, to] are now.
 */
export async function getGeneralData(from: string, to: string, now = new Date()): Promise<GeneralData> {
  const [rows, settings] = await Promise.all([prisma.ticket.findMany({
    where: { isValidTicket: true, archivedAt: null },
    select: {
      startDate: true, actualEnd: true, status: true, canUserSolve: true, documentationStatus: true,
      subcontractor: true, designPartner: true, isOutlier: true,
    },
  }), getDashboardSettings()])
  const tickets: GeneralRow[] = rows.map(r => ({
    start: r.startDate, end: r.actualEnd, status: r.status, canUserSolve: r.canUserSolve,
    documentationStatus: r.documentationStatus, subcontractor: r.subcontractor, designPartner: r.designPartner, isOutlier: r.isOutlier,
  }))
  return buildGeneralData(tickets, { from, to }, brusselsYmd(now), settings.firstReplyPromiseDays)
}
