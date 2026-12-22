import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const currentPassword = body?.currentPassword
  const newPassword = body?.newPassword
  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    return NextResponse.json({ error: 'Current password is required' }, { status: 400 })
  }
  if (typeof newPassword !== 'string') {
    return NextResponse.json({ error: 'New password is required' }, { status: 400 })
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, password: true, active: true },
  })
  if (!user || !user.active) return NextResponse.json({ error: 'User not found' }, { status: 404 })

  const matches = await bcrypt.compare(currentPassword, user.password)
  if (!matches) return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 })

  if (newPassword.length < 8) {
    return NextResponse.json({ error: 'New password must be at least 8 characters' }, { status: 400 })
  }
  if (newPassword.length > 128) {
    return NextResponse.json({ error: 'New password must be at most 128 characters' }, { status: 400 })
  }
  if (newPassword === currentPassword) {
    return NextResponse.json({ error: 'New password must be different from the current password' }, { status: 400 })
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(newPassword, 12) },
  })
  return NextResponse.json({ ok: true })
}
