import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/report-api.server'
import { deleteReportExport, getReportExportFile } from '@/lib/report-archive.server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** Download: the stored bytes exactly as exported (never regenerated). Any admin may download. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const file = await getReportExportFile(id)
  if (!file) return NextResponse.json({ error: 'File not found' }, { status: 404 })
  const bytes = new Uint8Array(file.data)
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `attachment; filename="${file.filename.replace(/["\r\n]/g, '')}"`,
      'Content-Length': String(bytes.length),
      'Cache-Control': 'no-store',
    },
  })
}

/** Delete: only the person who exported the file. */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const guard = await requireAdmin()
  if ('error' in guard) return guard.error
  const { id } = await params
  const result = await deleteReportExport(id, guard.userId)
  if (result === 'not-found') return NextResponse.json({ error: 'File not found' }, { status: 404 })
  if (result === 'forbidden') return NextResponse.json({ error: 'Only the person who exported this file can delete it' }, { status: 403 })
  return NextResponse.json({ ok: true })
}
