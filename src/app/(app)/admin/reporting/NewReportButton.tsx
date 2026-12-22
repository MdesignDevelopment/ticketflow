'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, DatePicker, Popover, Select, useToast } from '@mdesign-solutions/ui'
import { REPORT_PRESETS, isReportPreset, resolveReportFrame, type ReportPreset } from '@/lib/report-frames'
import { brusselsYmd } from '@/lib/time-frames'

const toDate = (ymd: string) => new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)))
const pad = (n: number) => String(n).padStart(2, '0')
const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The page header's "New report" action: picks a time frame, then creates the report. */
export default function NewReportButton() {
  const router = useRouter()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [preset, setPreset] = useState<ReportPreset>('lastWeek')
  const [from, setFrom] = useState<string | null>(null)
  const [to, setTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const today = useMemo(() => brusselsYmd(new Date()), [])

  const resolved = useMemo(() => {
    try {
      return { frame: resolveReportFrame(preset, new Date(), { from, to }), error: null as string | null }
    } catch (err) {
      return { frame: null, error: preset === 'custom' && !from && !to ? null : err instanceof Error ? err.message : null }
    }
  }, [preset, from, to])

  async function create() {
    setBusy(true)
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset, from, to }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ tone: 'danger', title: 'Report not created', message: data.error ?? 'Something went wrong. Try again.' })
        return
      }
      // Starts empty: the author adds blocks (or picks a template instead, which seeds them).
      await fetch(`/api/reports/${data.report.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocks: [] }),
      }).catch(() => {})
      setOpen(false)
      router.push(`/admin/reporting/${data.report.id}`)
    } catch {
      toast({ tone: 'danger', title: 'Report not created', message: 'Network error. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      title="New report"
      width="min(480px, calc(100vw - 32px))"
      placement="bottom-end"
      trigger={<Button variant="primary" iconStart="plus">New report</Button>}
      footer={
        <>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={create} loading={busy} disabled={busy || !resolved.frame}>Create report</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            label="Time frame"
            options={REPORT_PRESETS.map(p => ({ value: p.id, label: p.label }))}
            value={preset}
            onChange={e => { if (isReportPreset(e.target.value)) setPreset(e.target.value) }}
            disabled={busy}
          />
          {preset === 'custom' && (
            <>
              <DatePicker
                label="From"
                locale="en-GB"
                value={from ? toDate(from) : null}
                max={toDate(today)}
                onChange={d => setFrom(d ? toYmd(d) : null)}
                disabled={busy}
              />
              <DatePicker
                label="To"
                locale="en-GB"
                value={to ? toDate(to) : null}
                max={toDate(today)}
                onChange={d => setTo(d ? toYmd(d) : null)}
                disabled={busy}
              />
            </>
          )}
        </div>
        <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }} aria-live="polite">
          {resolved.frame
            ? <>{resolved.frame.currentText} <span>({resolved.frame.previousText})</span></>
            : resolved.error ?? 'Choose the first and last day of the period.'}
        </p>
      </div>
    </Popover>
  )
}
