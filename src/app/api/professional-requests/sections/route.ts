import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { forbidUnlessManager, isUniqueViolation } from '@/lib/professional-requests.server'

export async function POST(req: NextRequest) {
  const denied = await forbidUnlessManager()
  if (denied) return denied

  const body = await req.json().catch(() => ({}))
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) return NextResponse.json({ error: 'Section name is required' }, { status: 400 })

  // New sections go to the end.
  const last = await prisma.professionalRequestSection.findFirst({ orderBy: { order: 'desc' }, select: { order: true } })
  try {
    const section = await prisma.professionalRequestSection.create({
      data: { name, order: (last?.order ?? -1) + 1 },
      include: { links: true },
    })
    return NextResponse.json(section, { status: 201 })
  } catch (e) {
    if (isUniqueViolation(e)) return NextResponse.json({ error: 'A section with this name already exists' }, { status: 409 })
    throw e
  }
}
