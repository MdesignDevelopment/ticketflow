import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { forbidUnlessManager, isBadReference, isNotFound, parseLink } from '@/lib/professional-requests.server'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await forbidUnlessManager()
  if (denied) return denied

  const { id } = await params
  const parsed = parseLink(await req.json().catch(() => ({})))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  try {
    const link = await prisma.professionalRequestLink.update({ where: { id }, data: parsed.data })
    return NextResponse.json(link)
  } catch (e) {
    if (isNotFound(e)) return NextResponse.json({ error: 'Link not found' }, { status: 404 })
    if (isBadReference(e)) return NextResponse.json({ error: 'That section no longer exists' }, { status: 400 })
    throw e
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await forbidUnlessManager()
  if (denied) return denied

  const { id } = await params
  try {
    await prisma.professionalRequestLink.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    if (isNotFound(e)) return NextResponse.json({ error: 'Link not found' }, { status: 404 })
    throw e
  }
}
