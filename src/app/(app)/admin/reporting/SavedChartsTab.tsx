'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Dialog, EmptyState, IconButton, Table, TextField, useToast, type TableColumn } from '@mdesign-solutions/ui'
import { formatNumericDateTime } from '@/lib/business-days'
import { CHART_SPLIT_LABEL, CHART_TYPE_INFO, defaultChartTitle } from '@/lib/custom-chart'
import type { SavedChartSummary } from '@/lib/saved-charts.server'
import ConfirmDeleteDialog from './ConfirmDeleteDialog'

/** What a saved chart shows, in words: "Tickets received by design partner · Bars · filtered by Urgency". */
function describe(c: SavedChartSummary): string {
  const type = CHART_TYPE_INFO[c.config.type].label
  const filters = c.config.filters.map(f => CHART_SPLIT_LABEL[f.field]).join(', ')
  return [defaultChartTitle(c.config), type, filters ? `filtered by ${filters}` : null].filter(Boolean).join(' · ')
}

export default function SavedChartsTab({ charts }: { charts: SavedChartSummary[] }) {
  const router = useRouter()
  const { toast } = useToast()
  const [renaming, setRenaming] = useState<SavedChartSummary | null>(null)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<SavedChartSummary | null>(null)
  const [busy, setBusy] = useState(false)

  async function rename() {
    if (!renaming) return
    setBusy(true)
    try {
      const res = await fetch(`/api/saved-charts/${renaming.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setNameError(data.error ?? 'The chart couldn’t be renamed.'); return }
      toast({ tone: 'success', title: 'Chart renamed' })
      setRenaming(null)
      router.refresh()
    } catch {
      setNameError('Network error. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    try {
      const res = await fetch(`/api/saved-charts/${deleting.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ tone: 'danger', title: 'Chart not deleted', message: data.error ?? 'Something went wrong. Try again.' })
        return
      }
      toast({ tone: 'success', title: 'Chart deleted', message: 'Reports that use it keep their copy.' })
      setDeleting(null)
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'Chart not deleted', message: 'Network error. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const columns: TableColumn<SavedChartSummary>[] = [
    { key: 'name', header: 'Name', render: c => <span className="label">{c.name}</span> },
    { key: 'shows', header: 'Shows', render: c => <span style={{ color: 'var(--ink-muted)' }}>{describe(c)}</span> },
    { key: 'by', header: 'Saved by', render: c => c.createdByName },
    { key: 'updated', header: 'Last changed', render: c => formatNumericDateTime(new Date(c.updatedAt)) },
    {
      key: 'actions', header: <span className="sr-only">Actions</span>, align: 'end',
      render: c => (
        <span className="inline-flex gap-1">
          <IconButton icon="pencil" size="sm" label={`Rename ${c.name}`} onClick={() => { setRenaming(c); setName(c.name); setNameError(null) }} />
          <IconButton icon="trash-2" size="sm" variant="danger" label={`Delete ${c.name}`} onClick={() => setDeleting(c)} />
        </span>
      ),
    },
  ]

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="heading-sm" style={{ margin: 0 }}>Saved charts</h2>
        <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>
          Custom charts saved from a report, ready to add to any other report from its “Add a block” panel. Each report
          keeps its own copy: renaming or deleting a chart here doesn’t change reports that use it.
        </p>
      </div>
      <Table
        columns={columns}
        rows={charts}
        rowKey="id"
        empty={
          <EmptyState title="No saved charts yet" pattern={false}>
            In a report, add a Custom chart block, set it up, then choose “Save to library”.
          </EmptyState>
        }
      />

      {renaming && (
        <Dialog
          open
          title="Rename this chart?"
          size="sm"
          onClose={() => { if (!busy) setRenaming(null) }}
          footer={
            <>
              <Button variant="secondary" onClick={() => setRenaming(null)} disabled={busy}>Cancel</Button>
              <Button variant="primary" onClick={rename} loading={busy} disabled={busy}>Rename chart</Button>
            </>
          }
        >
          <TextField label="Name" value={name} maxLength={120} error={nameError ?? undefined} autoFocus
            onChange={e => { setName(e.target.value); setNameError(null) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void rename() } }} />
        </Dialog>
      )}
      <ConfirmDeleteDialog
        open={!!deleting}
        title="Delete this saved chart?"
        busy={busy}
        confirmLabel="Delete chart"
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      >
        <p className="body-ui" style={{ margin: 0 }}>“{deleting?.name}” is removed from the library. Reports that use it keep their own copy.</p>
      </ConfirmDeleteDialog>
    </section>
  )
}
