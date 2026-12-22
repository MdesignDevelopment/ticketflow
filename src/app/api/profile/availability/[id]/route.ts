import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'

type Params = { params: Promise<{ id: string }> }

/** Removes one of the signed-in user's own away periods. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const { count } = await prisma.unavailability.deleteMany({ where: { id, userId } })
  if (count === 0) return NextResponse.json({ error: 'Period not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
