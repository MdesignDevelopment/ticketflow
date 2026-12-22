import { prisma } from '@/lib/prisma'
import { lastCompletedWeek, weekOf, weeksEndingWith } from '@/lib/be-calendar'
import { getOpenL2Ages } from '@/app/(app)/admin/internal-dashboard/l2/getL2Data'

/** The live data some setting previews draw on. */
export interface SettingsPreviewData {
  /** Business days at L2 of each escalation open now. */
  l2Ages: number[]
  /** Tickets received in each of the last 52 full weeks, oldest first. */
  weeks: { id: string; label: string; received: number }[]
}

/** The most weeks the "Weeks in trend charts" setting allows. */
const MAX_WEEKS = 52

export async function getSettingsPreview(now = new Date()): Promise<SettingsPreviewData> {
  const weeks = weeksEndingWith(lastCompletedWeek(now), MAX_WEEKS)
  const [l2Ages, tickets] = await Promise.all([
    getOpenL2Ages(now),
    prisma.ticket.findMany({
      where: { isValidTicket: true, archivedAt: null, createdAt: { gte: weeks[0].start } },
      select: { receivedAt: true, createdAt: true },
    }),
  ])
  const counts = new Map<string, number>()
  for (const t of tickets) {
    const id = weekOf(t.receivedAt ?? t.createdAt).id
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return {
    l2Ages,
    weeks: weeks.map(w => ({ id: w.id, label: `Week ${Number(w.id.slice(-2))}`, received: counts.get(w.id) ?? 0 })),
  }
}
