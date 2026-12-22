import { auth } from '@/lib/auth'
import { notFound, redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { buildReportSnapshot, toSummary } from '@/lib/report-api.server'
import { readSnapshot, type ReportSnapshot } from '@/lib/report-snapshot'
import { storedBlocks } from '@/lib/report-blocks'
import ReportDetail from './ReportDetail'

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const user = session?.user as { id?: string; role?: string } | undefined
  if (user?.role !== 'ADMIN') redirect('/dashboard')

  const { id } = await params
  const r = await prisma.report.findUnique({ where: { id }, include: { author: { select: { name: true } } } })
  if (!r) notFound()

  // A draft recalculates on every open; a final report only ever shows its frozen figures.
  const figures: ReportSnapshot | null = r.status === 'FINAL' ? readSnapshot(r.figures) : await buildReportSnapshot(r)
  const blocks = storedBlocks(r.blocks, r.bodyHtml)

  return (
    <div className="tf-page">
      <ReportDetail
        report={{ ...toSummary(r), bodyHtml: r.bodyHtml, blocks }}
        figures={figures}
        isAuthor={r.authorId === user.id}
      />
    </div>
  )
}
