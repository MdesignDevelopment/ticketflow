import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { buildReportSnapshot, loadEditableReport, requireAdmin, toSummary } from '@/lib/report-api.server'
import { sanitizeReportHtml } from '@/lib/report-html'
import { readSnapshot } from '@/lib/report-snapshot'
import { sanitizeBlocks, storedBlocks } from '@/lib/report-blocks'

type Ctx = { params: Promise<{ id: string }> }
const MAX_BODY = 2_000_000

export async function GET(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const r = await prisma.report.findUnique({ where: { id }, include: { author: { select: { name: true } } } })
  if (!r) return NextResponse.json({ error: 'Report not found' }, { status: 404 })
  // A draft recalculates on every open; a final report only ever shows its frozen figures.
  const figures = r.status === 'FINAL' ? readSnapshot(r.figures) : await buildReportSnapshot(r)
  const blocks = storedBlocks(r.blocks, r.bodyHtml)
  return NextResponse.json({ report: { ...toSummary(r), bodyHtml: r.bodyHtml, blocks }, figures })
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const found = await loadEditableReport(id, guard.userId)
  if ('error' in found) return found.error

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid body' }, { status: 400 })

  const data: { title?: string; bodyHtml?: string; blocks?: Prisma.InputJsonValue } = {}
  if (body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    if (!title) return NextResponse.json({ error: 'The title can’t be empty.' }, { status: 400 })
    if (title.length > 200) return NextResponse.json({ error: 'The title is too long (max 200 characters).' }, { status: 400 })
    data.title = title
  }
  if (body.bodyHtml !== undefined) {
    if (typeof body.bodyHtml !== 'string' || body.bodyHtml.length > MAX_BODY) {
      return NextResponse.json({ error: 'Invalid write-up.' }, { status: 400 })
    }
    data.bodyHtml = sanitizeReportHtml(body.bodyHtml)
  }
  if (body.blocks !== undefined) {
    const blocks = sanitizeBlocks(body.blocks)
    if (!blocks) return NextResponse.json({ error: 'Invalid blocks.' }, { status: 400 })
    data.blocks = blocks as unknown as Prisma.InputJsonValue
  }
  if (!Object.keys(data).length) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })

  // The status condition makes this atomic with finalising: a report finalised meanwhile is refused.
  const res = await prisma.report.updateMany({ where: { id, status: 'DRAFT', authorId: guard.userId }, data })
  if (res.count === 0) return NextResponse.json({ error: 'Final reports can’t be changed' }, { status: 409 })
  const updated = await prisma.report.findUniqueOrThrow({ where: { id }, include: { author: { select: { name: true } } } })
  const updatedBlocks = storedBlocks(updated.blocks, updated.bodyHtml)
  return NextResponse.json({ report: { ...toSummary(updated), bodyHtml: updated.bodyHtml, blocks: updatedBlocks } })
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const found = await loadEditableReport(id, guard.userId)
  if ('error' in found) return found.error
  const res = await prisma.report.deleteMany({ where: { id, status: 'DRAFT', authorId: guard.userId } })
  if (res.count === 0) return NextResponse.json({ error: 'Final reports can’t be deleted' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
