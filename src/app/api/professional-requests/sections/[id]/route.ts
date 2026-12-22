import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { forbidUnlessManager, isNotFound, isUniqueViolation } from '@/lib/professional-requests.server'

/** Rename a section. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await forbidUnlessManager()
  if (denied) return denied

  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) return NextResponse.json({ error: 'Section name is required' }, { status: 400 })

  try {
    const section = await prisma.professionalRequestSection.update({ where: { id }, data: { name } })
    return NextResponse.json(section)
  } catch (e) {
    if (isUniqueViolation(e)) return NextResponse.json({ error: 'A section with this name already exists' }, { status: 409 })
    if (isNotFound(e)) return NextResponse.json({ error: 'Section not found' }, { status: 404 })
    throw e
  }
}

/** Delete a section and, with it, every link it holds. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await forbidUnlessManager()
  if (denied) return denied

  const { id } = await params
  try {
    await prisma.professionalRequestSection.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    if (isNotFound(e)) return NextResponse.json({ error: 'Section not found' }, { status: 404 })
    throw e
  }
}
