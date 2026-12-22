'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert, Button, Checkbox, DatePicker, Dialog, RadioGroup, Select, Skeleton, useToast,
} from '@mdesign-solutions/ui'
import { MultiSelect } from '@/components/ui/MultiSelect'
import {
  EMPTY_TODAY_FILTERS, EMPTY_TRENDS_FILTERS, NO_TOPIC, TODAY_SECTIONS,
  countTodayFilters, countTrendsFilters, todayFiltersToQuery, trendsFiltersToQuery,
  type ExportOptions, type TodayExportFilters, type TodaySection, type TrendsExportFilters,
} from '@/lib/export-filters'
import { TIME_FRAMES, describeTimeFrame, resolveTimeFrame, timeFrameLabel, type TimeFrame } from '@/lib/time-frames'
import { ON_HOLD_REASON_OPTIONS, REASON_NOT_SET } from '@/lib/on-hold-reasons'
import { TICKET_STATUS_OPTIONS } from '@/components/ui/TicketPills'
import { DEFAULT_TREND_PERIOD, TREND_PERIODS, type TrendPeriod } from '@/lib/trend-periods'

interface Props {
  open: boolean
  onClose: () => void
  kind: 'today' | 'trends'
  scope?: 'team' | 'mine'
  /** Trends only: the period shown on the page, the PDF report's default period. */
  period?: TrendPeriod
}

/** A local Date from the DatePicker to 'yyyy-mm-dd'. */
function toYmd(d: Date | null): string | null {
  if (!d) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function fromYmd(s: string | null): Date | null {
  if (!s) return null
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * Export dialog for the dashboard: pick filters, then download. Nothing chosen = everything is
 * downloaded. Options (partners, engineers, topics…) are fetched once and kept for later opens.
 */
export default function ExportDialog({ open, onClose, kind, scope = 'team', period = DEFAULT_TREND_PERIOD }: Props) {
  const { toast } = useToast()
  const [options, setOptions] = useState<ExportOptions | null>(null)
  const [failed, setFailed] = useState(false)
  const [today, setToday] = useState<TodayExportFilters>({ ...EMPTY_TODAY_FILTERS, scope })
  const [trends, setTrends] = useState<TrendsExportFilters>(EMPTY_TRENDS_FILTERS)
  // The PDF report is the Trends page: it covers a Trends period, not the Excel list's time frame.
  const [pdfPeriod, setPdfPeriod] = useState<TrendPeriod>(period)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard/export/options')
      if (!res.ok) throw new Error(String(res.status))
      setOptions((await res.json()) as ExportOptions)
    } catch {
      setFailed(true)
    }
  }, [])

  const retry = () => {
    setFailed(false)
    void load()
  }

  // Each time the dialog opens: reset the filters (during render, on the closed -> open edge).
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setToday({ ...EMPTY_TODAY_FILTERS, scope })
      setTrends(EMPTY_TRENDS_FILTERS)
      setPdfPeriod(period)
    }
  }

  // Fetch the options on first open only.
  const started = useRef(false)
  useEffect(() => {
    if (open && !started.current) {
      started.current = true
      void load()
    }
  }, [open, load])

  const isToday = kind === 'today'
  const isPdf = !isToday && trends.format === 'pdf'
  const filterCount = isToday ? countTodayFilters(today) : countTrendsFilters(isPdf ? { ...trends, frame: 'all' } : trends)
  const sectionCount = isToday ? today.sections.length : 0
  const anySet = filterCount > 0 || sectionCount > 0

  let summary: string
  if (!anySet) {
    summary = isToday ? 'No filters: every list, all tickets.' : isPdf ? 'No filters: the report covers every ticket of the period.' : 'No filters: everything will be downloaded.'
  } else {
    const parts: string[] = []
    if (filterCount > 0) parts.push(`${plural(filterCount, 'filter')} applied`)
    if (isToday && sectionCount > 0) parts.push(`${sectionCount} of ${TODAY_SECTIONS.length} lists`)
    summary = parts.join(' · ')
  }

  const fileKind = isToday ? 'Excel workbook' : trends.format === 'pdf' ? 'PDF report' : 'Excel ticket list'
  const downloadLabel = !isToday && trends.format === 'pdf' ? 'Download PDF' : 'Download Excel'

  function clear() {
    if (isToday) setToday({ ...EMPTY_TODAY_FILTERS, scope: today.scope })
    else setTrends({ ...EMPTY_TRENDS_FILTERS, format: trends.format })
  }

  function download() {
    const url = isToday
      ? `/api/dashboard/today-export?${todayFiltersToQuery(today)}`
      : isPdf
        ? `/api/dashboard/export-pdf?${trendsFiltersToQuery({ ...trends, frame: 'all', from: null, to: null })}&period=${pdfPeriod}`
        : `/api/dashboard/export?${trendsFiltersToQuery(trends)}`
    window.open(url, '_blank')
    onClose()
    const frame = isToday ? today.frame : trends.frame
    const base = anySet ? summary.replace(/^No filters: /, '') : 'no filters, everything included'
    const when = isPdf
      ? ` · ${TREND_PERIODS.find(p => p.id === pdfPeriod)?.label ?? ''}`
      : frame !== 'all' ? ` · ${timeFrameLabel(frame)}` : ''
    toast({
      tone: 'success',
      title: 'Export started',
      message: `${fileKind} with ${base}${when}.`,
    })
  }

  function timeFrameField(
    f: { frame: TimeFrame; from: string | null; to: string | null },
    set: (patch: { frame?: TimeFrame; from?: string | null; to?: string | null }) => void,
    hint: string,
  ) {
    const preview = f.frame !== 'all' && f.frame !== 'custom'
      ? describeTimeFrame(f.frame, resolveTimeFrame(f.frame, new Date(), { from: f.from, to: f.to }))
      : null
    return (
      <div className="flex flex-col gap-2">
        <Select
          label="Time frame"
          hint={hint}
          options={TIME_FRAMES.map(t => ({ value: t.id, label: t.label }))}
          value={f.frame}
          onChange={e => set({ frame: e.target.value as TimeFrame })}
        />
        {f.frame === 'custom' && (
          <DatePicker
            mode="range"
            locale="en-GB"
            label="From – To"
            value={{ start: fromYmd(f.from), end: fromYmd(f.to) }}
            onChange={r => set({ from: toYmd(r.start), to: toYmd(r.end) })}
          />
        )}
        {preview && <p className="body-sm m-0" style={{ color: 'var(--ink-muted)' }}>{preview}</p>}
      </div>
    )
  }

  const partnerOptions = (options?.partners ?? []).map(p => ({ value: p, label: p }))
  const subcontractorOptions = (options?.subcontractors ?? []).map(p => ({ value: p, label: p }))
  const engineerOptions = (options?.engineers ?? []).map(e => ({ value: e.id, label: e.name }))
  const topicOptions = [{ value: NO_TOPIC, label: 'No topic' }, ...(options?.topics ?? []).map(t => ({ value: t, label: t }))]
  const reasonOptions = [...ON_HOLD_REASON_OPTIONS, { value: 'NOT_SET', label: REASON_NOT_SET.label }]

  function toggleSection(id: TodaySection, checked: boolean) {
    setToday(f => ({
      ...f,
      sections: checked ? [...f.sections, id] : f.sections.filter(s => s !== id),
    }))
  }

  const todayBody = (
    <>
      {timeFrameField(today, patch => setToday(f => ({ ...f, ...patch })),
        'Keeps tickets that started in this period. Summary and workload still cover everything.')}
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="label mb-1">Lists to include</legend>
        <p className="body-sm mb-2" style={{ color: 'var(--ink-muted)' }}>Leave all unchecked to include every list.</p>
        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
          {TODAY_SECTIONS.map(s => (
            <Checkbox
              key={s.id}
              label={s.label}
              checked={today.sections.includes(s.id)}
              onChange={e => toggleSection(s.id, e.target.checked)}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="label mb-2">Filter tickets</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <MultiSelect
            label="Partner"
            placeholder="All partners"
            options={partnerOptions}
            value={today.partners}
            onChange={partners => setToday(f => ({ ...f, partners }))}
            selectAllLabel="Select all partners"
          />
          {today.scope === 'team' && (
            <MultiSelect
              label="Owner"
              placeholder="All owners"
              options={engineerOptions}
              value={today.engineerIds}
              onChange={engineerIds => setToday(f => ({ ...f, engineerIds }))}
            />
          )}
          <MultiSelect
            label="Topic"
            placeholder="All topics"
            options={topicOptions}
            value={today.topics}
            onChange={topics => setToday(f => ({ ...f, topics }))}
          />
          <MultiSelect
            label="On-hold reason"
            placeholder="All reasons"
            options={reasonOptions}
            value={today.reasons}
            onChange={reasons => setToday(f => ({ ...f, reasons }))}
          />
        </div>
        <Checkbox
          label="Only L2 tickets missing a Jira link"
          checked={today.jiraMissing}
          onChange={e => setToday(f => ({ ...f, jiraMissing: e.target.checked }))}
        />
      </fieldset>
    </>
  )

  const trendsBody = (
    <>
      <RadioGroup
        label="Format"
        orientation="horizontal"
        options={[{ value: 'xlsx', label: 'Excel: ticket list' }, { value: 'pdf', label: 'PDF: report' }]}
        value={trends.format}
        onChange={v => setTrends(f => ({ ...f, format: v as 'xlsx' | 'pdf' }))}
      />
      {isPdf ? (
        <Select
          label="Period"
          hint="The report shows the Trends page for this period, compared with the one before."
          options={TREND_PERIODS.map(p => ({ value: p.id, label: p.label }))}
          value={pdfPeriod}
          onChange={e => setPdfPeriod(e.target.value as TrendPeriod)}
        />
      ) : timeFrameField(trends, patch => setTrends(f => ({ ...f, ...patch })), 'Tickets that started in this period.')}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MultiSelect
          label="Partner"
          placeholder="All partners"
          options={partnerOptions}
          value={trends.partners}
          onChange={partners => setTrends(f => ({ ...f, partners }))}
          selectAllLabel="Select all partners"
        />
        <MultiSelect
          label="Subcontractor"
          placeholder="All subcontractors"
          options={subcontractorOptions}
          value={trends.subcontractors}
          onChange={subcontractors => setTrends(f => ({ ...f, subcontractors }))}
        />
        <MultiSelect
          label="Engineer"
          placeholder="All engineers"
          options={engineerOptions}
          value={trends.engineerIds}
          onChange={engineerIds => setTrends(f => ({ ...f, engineerIds }))}
        />
        <MultiSelect
          label="Status"
          placeholder="All statuses"
          options={TICKET_STATUS_OPTIONS}
          value={trends.statuses}
          onChange={statuses => setTrends(f => ({ ...f, statuses }))}
        />
        <MultiSelect
          label="Topic"
          placeholder="All topics"
          options={topicOptions}
          value={trends.topics}
          onChange={topics => setTrends(f => ({ ...f, topics }))}
        />
      </div>
    </>
  )

  let body: React.ReactNode
  if (failed) {
    body = (
      <Alert
        tone="danger"
        title="Couldn't load the filter options"
        action={<Button size="sm" variant="secondary" onClick={retry}>Try again</Button>}
      >
        Check your connection and try again.
      </Alert>
    )
  } else if (!options) {
    body = (
      <div role="status" aria-label="Loading filter options" className="flex flex-col gap-3">
        <Skeleton variant="block" height={40} />
        <Skeleton variant="block" height={96} />
        <Skeleton variant="block" height={40} />
        <Skeleton variant="block" height={40} />
      </div>
    )
  } else {
    body = (
      <div className="flex flex-col gap-4">
        {isToday ? todayBody : trendsBody}
        <p className="body-sm m-0" style={{ color: 'var(--ink-muted)' }} aria-live="polite">{summary}</p>
      </div>
    )
  }

  const ready = !!options && !failed

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={isToday ? "Export today's lists" : 'Export tickets'}
      description={isToday ? 'Excel workbook, one sheet per list.' : 'Excel ticket list or PDF report.'}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={clear} disabled={!ready || !anySet}>Clear filters</Button>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" iconStart="download" onClick={download} disabled={!ready}>{downloadLabel}</Button>
          </div>
        </div>
      }
    >
      {body}
    </Dialog>
  )
}
