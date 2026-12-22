import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdmin, toSummary } from '@/lib/report-api.server'
import { defaultReportTitle, isReportPreset, resolveReportFrame } from '@/lib/report-frames'

export async function GET() {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const reports = await prisma.report.findMany({
    orderBy: { createdAt: 'desc' },
    include: { author: { select: { name: true } } },
  })
  return NextResponse.json({ reports: reports.map(toSummary) })
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error

  const body = await req.json().catch(() => null)
  if (!body || !isReportPreset(body.preset)) {
    return NextResponse.json({ error: 'Choose a time frame.' }, { status: 400 })
  }
  let frame
  try {
    frame = resolveReportFrame(body.preset, new Date(), body.preset === 'custom' ? { from: body.from, to: body.to } : undefined)
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Invalid time frame.' }, { status: 400 })
  }

  const report = await prisma.report.create({
    data: {
      title: defaultReportTitle(frame.preset, frame.current),
      framePreset: frame.preset,
      fromDay: frame.current.from,
      toDay: frame.current.to,
      prevFromDay: frame.previous.from,
      prevToDay: frame.previous.to,
      authorId: guard.userId,
      blocks: [],
    },
    include: { author: { select: { name: true } } },
  })
  return NextResponse.json({ report: toSummary(report) }, { status: 201 })
}
