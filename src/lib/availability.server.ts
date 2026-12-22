import { prisma } from '@/lib/prisma'
import { brusselsYmd } from '@/lib/time-frames'
import { awayError, awayLabel, dateToYmd, ymdToDate, type AwayKind } from '@/lib/availability'

/** Today as a Brussels day, yyyy-mm-dd. */
export const todayYmd = (now: Date = new Date()) => brusselsYmd(now)

/** Who is away today, by user id: the period's kind and last day. */
export async function awayToday(userIds?: string[], now: Date = new Date()): Promise<Map<string, { kind: AwayKind; end: string }>> {
  const today = ymdToDate(todayYmd(now))
  const rows = await prisma.unavailability.findMany({
    where: { startDate: { lte: today }, endDate: { gte: today }, ...(userIds ? { userId: { in: userIds } } : {}) },
    select: { userId: true, kind: true, endDate: true },
  })
  return new Map(rows.map(r => [r.userId, { kind: r.kind, end: dateToYmd(r.endDate) }]))
}

/** Days ahead the Daily operations page looks for leave and project work that is about to start. */
export const UPCOMING_DAYS = 7

/** Each user's next period starting after today and within `days` days: kind and first day. */
export async function awaySoon(userIds: string[], days: number = UPCOMING_DAYS, now: Date = new Date()): Promise<Map<string, { kind: AwayKind; start: string }>> {
  const today = ymdToDate(todayYmd(now))
  const last = new Date(today.getTime() + days * 86_400_000)
  const rows = await prisma.unavailability.findMany({
    where: { userId: { in: userIds }, startDate: { gt: today, lte: last } },
    orderBy: { startDate: 'asc' },
    select: { userId: true, kind: true, startDate: true },
  })
  const soon = new Map<string, { kind: AwayKind; start: string }>()
  for (const r of rows) if (!soon.has(r.userId)) soon.set(r.userId, { kind: r.kind, start: dateToYmd(r.startDate) })
  return soon
}

/**
 * Adds `away` ("On leave until 3 Jan 2027") to each user who is away today, for the assignment pickers.
 * `viewerId` is left free: engineers may still take a ticket themselves.
 */
export async function withAway<T extends { id: string }>(users: T[], viewerId?: string, now: Date = new Date()): Promise<(T & { away: string | null })[]> {
  if (users.length === 0) return []
  const away = await awayToday(users.map(u => u.id), now)
  return users.map(u => {
    const p = u.id === viewerId ? undefined : away.get(u.id)
    return { ...u, away: p ? awayLabel(p) : null }
  })
}

/**
 * The error to return when someone assigns a ticket to an engineer who is away today, or null.
 * Engineers may still take a ticket themselves (`actorId`): the block protects them from others.
 */
export async function assignmentBlock(userIds: string[], actorId: string | undefined, now: Date = new Date()): Promise<string | null> {
  const others = [...new Set(userIds)].filter(id => id && id !== actorId)
  if (others.length === 0) return null
  const away = await awayToday(others, now)
  const first = others.find(id => away.has(id))
  if (!first) return null
  const user = await prisma.user.findUnique({ where: { id: first }, select: { name: true } })
  return awayError(user?.name ?? 'This engineer', away.get(first)!)
}
