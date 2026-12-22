'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, EmptyState, Select, Table, Tag, useToast, type TableColumn } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import { formatNumericDateTime } from '@/lib/business-days'
import { formatRangeText } from '@/lib/report-frames'
import { formatSizeKb } from '@/lib/report-archive'
import type { ReportExportRow } from '@/lib/report-archive.server'
import ConfirmDeleteDialog from './ConfirmDeleteDialog'
import ReportStatusPill from './ReportStatusPill'

export default function ArchiveTab({ rows, capped, years, authors, year, author, currentUserId }: {
  rows: ReportExportRow[]
  capped: boolean
  years: string[]
  authors: { id: string; name: string }[]
  year: string
  author: string
  currentUserId: string
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [deleting, setDeleting] = useState<ReportExportRow | null>(null)
  const [busy, setBusy] = useState(false)

  const go = (y: string, a: string) => {
    const q = new URLSearchParams({ tab: 'archive' })
    if (y) q.set('year', y)
    if (a) q.set('author', a)
    router.push(`/admin/reporting?${q}`, { scroll: false })
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    try {
      const res = await fetch(`/api/report-exports/${deleting.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ tone: 'danger', title: 'File not deleted', message: data.error ?? 'Something went wrong. Try again.' })
        return
      }
      toast({ tone: 'success', title: 'File deleted from the archive' })
      setDeleting(null)
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'File not deleted', message: 'Network error. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const columns: TableColumn<ReportExportRow>[] = [
    {
      key: 'report', header: 'Report',
      render: r => (r.reportId
        ? <AppLink href={`/admin/reporting/${r.reportId}`}>{r.reportTitle}</AppLink>
        : <>{r.reportTitle} <span style={{ color: 'var(--ink-muted)' }}>(report deleted)</span></>),
    },
    { key: 'period', header: 'Period', render: r => formatRangeText(r.fromDay, r.toDay) },
    { key: 'format', header: 'Format', render: r => <Tag size="sm">{r.format === 'PDF' ? 'PDF' : 'Excel'}</Tag> },
    { key: 'status', header: 'Status at export', render: r => <ReportStatusPill status={r.reportStatus} /> },
    { key: 'by', header: 'Exported by', render: r => r.exportedByName },
    { key: 'at', header: 'Exported at', render: r => formatNumericDateTime(new Date(r.createdAt)) },
    { key: 'size', header: 'Size', align: 'end', mono: true, render: r => formatSizeKb(r.size) },
    {
      key: 'actions', header: <span className="sr-only">Actions</span>, align: 'end',
      render: r => (
        <span className="inline-flex items-center gap-1">
          <Button size="sm" variant="secondary" iconStart="download" href={`/api/report-exports/${r.id}`}>
            Download<span className="sr-only"> {r.filename}</span>
          </Button>
          {r.exportedById === currentUserId && (
            <Button size="sm" variant="danger" iconStart="trash-2" onClick={() => setDeleting(r)}>
              Delete<span className="sr-only"> {r.filename}</span>
            </Button>
          )}
        </span>
      ),
    },
  ]

  const filtered = !!(year || author)
  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <Select
          label="Year"
          options={[{ value: '', label: 'All years' }, ...years.map(y => ({ value: y, label: y }))]}
          value={year}
          onChange={e => go(e.target.value, author)}
        />
        <Select
          label="Exported by"
          options={[{ value: '', label: 'All admins' }, ...authors.map(a => ({ value: a.id, label: a.name }))]}
          value={author}
          onChange={e => go(year, e.target.value)}
        />
      </div>
      {rows.length ? (
        <>
          <Table caption="Exported files, newest first" columns={columns} rows={rows} rowKey="id" />
          {capped && <p className="caption" style={{ color: 'var(--ink-muted)', margin: 0 }}>Showing the 200 newest exports. Use the filters to find older ones.</p>}
        </>
      ) : (
        <EmptyState title={filtered ? 'No exports match these filters' : 'No exports yet'} icon="file-text" pattern={false}>
          {filtered ? 'Try another year or person.' : 'No exports yet. Exported PDF and Excel files will be listed here.'}
        </EmptyState>
      )}
      <ConfirmDeleteDialog
        open={!!deleting}
        title="Delete this file from the archive?"
        busy={busy}
        confirmLabel="Delete file"
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      >
        {deleting && <p style={{ margin: 0 }}>{deleting.filename} will be removed for good. The report itself is not affected.</p>}
      </ConfirmDeleteDialog>
    </>
  )
}
