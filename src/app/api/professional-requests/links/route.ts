import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { forbidUnlessManager, isBadReference, parseLink } from '@/lib/professional-requests.server'

export async function POST(req: NextRequest) {
  const denied = await forbidUnlessManager()
  if (denied) return denied

  const parsed = parseLink(await req.json().catch(() => ({})))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  try {
    const link = await prisma.professionalRequestLink.create({ data: parsed.data })
    return NextResponse.json(link, { status: 201 })
  } catch (e) {
    if (isBadReference(e)) return NextResponse.json({ error: 'That section no longer exists' }, { status: 400 })
    throw e
  }
}
