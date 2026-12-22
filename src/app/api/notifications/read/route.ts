import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { isComputedKey } from '@/lib/notification-keys'

const MAX = 200

/**
 * Marks bell items read for the signed-in user. `ids`: stored notifications (assignments, L2 requests and decisions;
 * only the user's own are touched). `keys`: items computed from state (help requests, long on-hold, overdue L2
 * requests), see src/lib/notification-keys.ts.
 */
export async function POST(req: NextRequest) {
  const session = await auth()
  const userId = (session?.user as { id?: string } | undefined)?.id
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => ({}))
  const ids = Array.isArray(body.ids) ? body.ids.filter((v: unknown): v is string => typeof v === 'string') : []
  const keys = Array.isArray(body.keys) ? body.keys.filter(isComputedKey) : []
  if (ids.length + keys.length === 0) return NextResponse.json({ error: 'Nothing to mark read.' }, { status: 400 })
  if (ids.length > MAX || keys.length > MAX) return NextResponse.json({ error: 'Too many items.' }, { status: 400 })

  const now = new Date()
  await prisma.$transaction([
    prisma.notification.updateMany({ where: { id: { in: ids }, userId, readAt: null }, data: { readAt: now } }),
    prisma.notificationRead.createMany({ data: keys.map((key: string) => ({ userId, key, readAt: now })), skipDuplicates: true }),
  ])
  return NextResponse.json({ ok: true })
}
