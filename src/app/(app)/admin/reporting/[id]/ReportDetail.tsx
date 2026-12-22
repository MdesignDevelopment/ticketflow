'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Breadcrumbs, Button, Dialog, Divider, Icon, IconButton, TextField, useToast } from '@mdesign-solutions/ui'
import { useClientNav } from '@/components/ui/LinkButton'
import { formatDayMonth, formatTime } from '@/lib/business-days'
import { formatRangeText, formatShortRange, reportWeekNumber } from '@/lib/report-frames'
import { reportHtmlIssues } from '@/lib/report-html'
import { brusselsYmd } from '@/lib/time-frames'
import type { ReportSnapshot } from '@/lib/report-snapshot'
import type { ReportBlock } from '@/lib/report-blocks'
import ReportBlocksEditor from './ReportBlocksEditor'
import type { ReportSummary } from '@/lib/report-api.server'
import ReportStatusPill from '../ReportStatusPill'

type Report = ReportSummary & { bodyHtml: string; blocks: ReportBlock[] }
type SaveState = 'ok' | 'error'

const AUTOSAVE_MS = 1500
const muted = { color: 'var(--ink-muted)', margin: 0 } as const

/** "18 Dec 2026, 10:10" (Brussels) */
function dateTime(iso: string) {
  const d = new Date(iso)
  return `${formatDayMonth(d)} ${brusselsYmd(d).slice(0, 4)}, ${formatTime(d)}`
}

function missingAltCount(blocks: ReportBlock[]): number {
  let n = 0
  for (const b of blocks) {
    if (b.type === 'text') n += reportHtmlIssues(b.html).missingAlt
    if (b.type === 'image' && b.src && !b.alt.trim()) n += 1
  }
  return n
}

export default function ReportDetail({ report: initial, figures: initialFigures, isAuthor }: {
  report: Report
  figures: ReportSnapshot | null
  isAuthor: boolean
}) {
  const router = useRouter()
  const nav = useClientNav()
  const { toast } = useToast()
  const [report, setReport] = useState(initial)
  const [figures, setFigures] = useState(initialFigures)
  const isFinal = report.status === 'FINAL'
  const canEdit = isAuthor && !isFinal

  // ---- title
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(initial.title)
  const [titleError, setTitleError] = useState<string | null>(null)
  const renameButton = useRef<HTMLButtonElement>(null)
  const titleCancelled = useRef(false)

  function stopEditingTitle() {
    setEditingTitle(false)
    setTimeout(() => renameButton.current?.focus(), 0)
  }

  async function saveTitle() {
    if (titleCancelled.current) { titleCancelled.current = false; return }
    const next = titleDraft.trim()
    if (next === report.title) { setTitleDraft(report.title); setTitleError(null); stopEditingTitle(); return }
    if (!next) { setTitleError('The title can’t be empty.'); return }
    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: next }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setTitleError(data.error ?? 'Couldn’t save the title.'); return }
      setReport(r => ({ ...r, title: data.report.title, updatedAt: data.report.updatedAt }))
      setTitleDraft(data.report.title)
      setTitleError(null)
      stopEditingTitle()
    } catch {
      setTitleError('Couldn’t save the title. Check your connection and try again.')
    }
  }

  // ---- blocks autosave
  const [blocks, setBlocks] = useState(initial.blocks)
  // Both change only when the text on screen changes: a re-render while a button is pressed rebuilds the DS icon
  // inside it and the browser drops the click, and a save starts on every blur.
  const [save, setSave] = useState<SaveState>('ok')
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const latest = useRef(initial.blocks)
  const savedBlocks = useRef(initial.blocks)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inflight = useRef<Promise<boolean> | null>(null)
  const idRef = useRef(report.id)

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    for (;;) {
      if (inflight.current) await inflight.current
      if (latest.current === savedBlocks.current) return true
      const sending = latest.current
      const run = (async () => {
        try {
          const body = JSON.stringify({ blocks: sending })
          const res = await fetch(`/api/reports/${idRef.current}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body, keepalive: body.length < 60_000,
          })
          if (res.status === 409) { router.refresh(); throw new Error('final') }
          if (!res.ok) throw new Error('failed')
          savedBlocks.current = sending
          setSave('ok')
          setLastSaved(formatTime(new Date()))
          return true
        } catch {
          setSave('error')
          return false
        }
      })()
      inflight.current = run
      const ok = await run
      inflight.current = null
      if (!ok) return false
    }
  }, [router])

  function onBlocksChange(next: ReportBlock[]) {
    latest.current = next
    setBlocks(next)
    if (next === savedBlocks.current) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void flush() }, AUTOSAVE_MS)
  }

  useEffect(() => {
    if (!canEdit) return
    const warn = (e: BeforeUnloadEvent) => { if (latest.current !== savedBlocks.current) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      if (latest.current !== savedBlocks.current) void flush() // leaving the page: save what is pending
    }
  }, [canEdit, flush])

  // ---- finalise / delete
  const [dialog, setDialog] = useState<null | 'final' | 'delete'>(null)
  const [busy, setBusy] = useState(false)

  async function finalise() {
    setBusy(true)
    try {
      if (!(await flush())) {
        toast({ tone: 'danger', title: 'Report not finalised', message: 'The content couldn’t be saved. Try again.' })
        return
      }
      const res = await fetch(`/api/reports/${report.id}/finalize`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ tone: 'danger', title: 'Report not finalised', message: data.error ?? 'Something went wrong. Try again.' })
        if (res.status === 409) router.refresh()
        return
      }
      setReport(data.report)
      setFigures(data.figures)
      setDialog(null)
      toast({ tone: 'success', title: 'Report marked as final' })
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'Report not finalised', message: 'Network error. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      latest.current = savedBlocks.current // nothing left to save
      if (timer.current) { clearTimeout(timer.current); timer.current = null }
      const res = await fetch(`/api/reports/${report.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ tone: 'danger', title: 'Draft not deleted', message: data.error ?? 'Something went wrong. Try again.' })
        return
      }
      toast({ tone: 'success', title: 'Draft deleted' })
      router.push('/admin/reporting')
    } catch {
      toast({ tone: 'danger', title: 'Draft not deleted', message: 'Network error. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  // ---- PDF export: fetched, so a failure shows a toast instead of leaving the page
  const [exporting, setExporting] = useState(false)

  async function exportPdf() {
    setExporting(true)
    try {
      if (canEdit && !(await flush())) {
        toast({ tone: 'danger', title: 'PDF not exported', message: 'The content couldn’t be saved first. Try again.' })
        return
      }
      const res = await fetch(`/api/reports/${report.id}/export/pdf`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: 'PDF not exported', message: data.error ?? 'Something went wrong. Try again.' })
        return
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'TicketFlow-report.pdf'
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      if (res.headers.get('X-Archive-Saved') === 'false') {
        toast({ tone: 'warning', title: 'PDF exported', message: 'Exported, but it couldn’t be saved to the archive.' })
      } else if (res.headers.get('X-Archive-Saved') === 'true') {
        toast({ tone: 'success', title: 'PDF exported', message: 'Saved to the archive.' })
      }
    } catch {
      toast({ tone: 'danger', title: 'PDF not exported', message: 'Network error. Try again.' })
    } finally {
      setExporting(false)
    }
  }

  const empty = blocks.length === 0
  const missingAlt = missingAltCount(blocks)
  const weekNo = reportWeekNumber(report.fromDay, report.toDay)
  const hasFigureBlocks = blocks.some(b => b.type === 'figure')

  function onBreadcrumbClick(e: MouseEvent<HTMLElement>) {
    const a = (e.target as HTMLElement).closest('a')
    const href = a?.getAttribute('href')
    if (a && href?.startsWith('/')) nav(e as unknown as MouseEvent<HTMLAnchorElement>, href)
  }

  return (
    <>
      <header className="flex flex-col gap-4">
        <div onClick={onBreadcrumbClick}>
          <Breadcrumbs items={[{ label: 'Reporting', href: '/admin/reporting' }, { label: report.title }]} />
        </div>

        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-col gap-2">
            {editingTitle ? (
              <div className="w-full max-w-xl">
                <TextField
                  label="Report title"
                  value={titleDraft}
                  error={titleError ?? undefined}
                  maxLength={200}
                  autoFocus
                  onFocus={() => { titleCancelled.current = false }}
                  onChange={e => { setTitleDraft(e.target.value); setTitleError(null) }}
                  onBlur={saveTitle}
                  onKeyDown={e => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') { titleCancelled.current = true; setTitleDraft(report.title); setTitleError(null); stopEditingTitle() }
                  }}
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="heading-lg" style={{ margin: 0 }}>{report.title}</h1>
                <ReportStatusPill status={report.status} />
                {canEdit && <IconButton ref={renameButton} icon="pencil" label="Rename report" onClick={() => setEditingTitle(true)} />}
              </div>
            )}
            <p className="body" style={{ margin: 0 }}>
              {weekNo !== null && <>Week {weekNo} · </>}
              {formatRangeText(report.fromDay, report.toDay)}
              {report.prevFromDay && report.prevToDay && (
                <span style={{ color: 'var(--ink-muted)' }}> · compared with {formatShortRange(report.prevFromDay, report.prevToDay, false)}</span>
              )}
            </p>
            <p className="body-sm" style={muted}>
              {figures && hasFigureBlocks && (
                <>
                  <Icon name={isFinal ? 'check' : 'refresh-cw'} size={14} aria-hidden style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                  {isFinal
                    ? `Figures frozen when the report was marked final${report.finalizedAt ? ` on ${dateTime(report.finalizedAt)}` : ''}.`
                    : 'Figures refresh each time this draft opens and freeze when you mark it final.'}
                  {' · '}
                </>
              )}
              {report.authorName}
              {empty && ` · Created ${dateTime(report.createdAt)}`}
              <span role="status" aria-live="polite">
                {save === 'error' ? (
                  <>{' · '}Couldn&apos;t save — <Button size="sm" variant="ghost" onClick={() => { void flush() }}>retry</Button></>
                ) : lastSaved ? (
                  ` · Saved ${lastSaved}`
                ) : empty ? null : (
                  ` · Updated ${dateTime(report.updatedAt)}`
                )}
              </span>
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" iconStart="download" loading={exporting} disabled={empty || exporting} onClick={() => { void exportPdf() }}>
                Export PDF
              </Button>
              {canEdit && (
                <Button variant="primary" iconStart="check" disabled={empty} onClick={() => setDialog('final')}>Mark as final</Button>
              )}
            </div>
            {canEdit && empty && <p className="body-sm" style={muted}>Add at least one block to export or finalise.</p>}
          </div>
        </div>
      </header>

      <Divider />

      {!isAuthor && !isFinal && (
        <Alert tone="info">This draft belongs to {report.authorName}. Only the author can edit it.</Alert>
      )}

      <div onBlurCapture={canEdit ? () => { void flush() } : undefined}>
        <ReportBlocksEditor
          reportId={report.id}
          blocks={blocks}
          onChange={onBlocksChange}
          figures={figures}
          period={report}
          canEdit={canEdit}
          mainFooter={canEdit && missingAlt > 0 && (
            <Alert tone="warning" title="Alt text missing">
              {missingAlt === 1 ? '1 image has' : `${missingAlt} images have`} no alt text. Describe each image for screen readers.
            </Alert>
          )}
          asideFooter={canEdit && (
            <div>
              <Button variant="ghost" size="sm" iconStart="trash-2" onClick={() => setDialog('delete')}>Delete draft</Button>
            </div>
          )}
        />
      </div>

      <Dialog
        open={dialog === 'final'}
        onClose={() => { if (!busy) setDialog(null) }}
        title="Mark this report as final?"
        description="Final reports can't be edited. The figures are frozen as they are now."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>Keep editing</Button>
            <Button variant="primary" onClick={finalise} loading={busy} disabled={busy}>Mark as final</Button>
          </>
        }
      />
      <Dialog
        open={dialog === 'delete'}
        onClose={() => { if (!busy) setDialog(null) }}
        title="Delete this draft?"
        description="The draft and its notes are removed for good."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>Keep draft</Button>
            <Button variant="danger" onClick={remove} loading={busy} disabled={busy}>Delete draft</Button>
          </>
        }
      />
    </>
  )
}
