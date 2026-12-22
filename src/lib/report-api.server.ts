// Shared guards and shapes of the report API routes (ADMIN only).
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import type { Report, User } from '@prisma/client'
import { getReportFigures } from '@/lib/report-figures.server'
import { chartRequests, storedBlocks } from '@/lib/report-blocks'
import type { ReportSnapshot } from '@/lib/report-snapshot'

export interface ReportSummary {
  id: string
  title: string
  framePreset: string
  fromDay: string
  toDay: string
  prevFromDay: string | null
  prevToDay: string | null
  status: 'DRAFT' | 'FINAL'
  authorId: string
  authorName: string
  createdAt: string
  updatedAt: string
  finalizedAt: string | null
}

export function toSummary(r: Report & { author: Pick<User, 'name'> }): ReportSummary {
  return {
    id: r.id, title: r.title, framePreset: r.framePreset, fromDay: r.fromDay, toDay: r.toDay,
    prevFromDay: r.prevFromDay, prevToDay: r.prevToDay, status: r.status, authorId: r.authorId,
    authorName: r.author.name, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
    finalizedAt: r.finalizedAt?.toISOString() ?? null,
  }
}

/** The middleware lets EXTERN_PLUS reach some admin paths, so every report API checks role === 'ADMIN' itself. */
export async function requireAdmin(): Promise<{ error: NextResponse } | { userId: string }> {
  const session = await auth()
  if (!session) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const user = session.user as { id?: string; role?: string } | undefined
  if (user?.role !== 'ADMIN' || !user.id) return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { userId: user.id }
}

export type EditGuard =
  | { error: NextResponse }
  | { report: Report & { author: Pick<User, 'name'> } }

/** Loads a report the caller may change: 404 unknown, 403 not the author, 409 not a draft. */
export async function loadEditableReport(id: string, userId: string): Promise<EditGuard> {
  const report = await prisma.report.findUnique({ where: { id }, include: { author: { select: { name: true } } } })
  if (!report) return { error: NextResponse.json({ error: 'Report not found' }, { status: 404 }) }
  if (report.authorId !== userId) return { error: NextResponse.json({ error: 'Only the author can change this report' }, { status: 403 }) }
  if (report.status !== 'DRAFT') return { error: NextResponse.json({ error: 'Final reports can’t be changed' }, { status: 409 }) }
  return { report }
}

/** Live figures for a report's periods and its custom charts (a draft on every open; finalising freezes the result). */
export async function buildReportSnapshot(
  r: Pick<Report, 'fromDay' | 'toDay' | 'prevFromDay' | 'prevToDay' | 'blocks' | 'bodyHtml'>, now: Date = new Date(),
): Promise<ReportSnapshot> {
  const current = { from: r.fromDay, to: r.toDay }
  const previous = r.prevFromDay && r.prevToDay ? { from: r.prevFromDay, to: r.prevToDay } : null
  return getReportFigures({ current, previous }, now, chartRequests(storedBlocks(r.blocks, r.bodyHtml)))
}
