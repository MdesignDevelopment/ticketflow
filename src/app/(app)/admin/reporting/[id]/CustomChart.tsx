'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert, BarChart, Button, Dialog, DonutChart, IconButton, LineChart, Select, TextField, ToggleButtonGroup,
  useToast,
} from '@mdesign-solutions/ui'
import { MultiSelect } from '@/components/ui/MultiSelect'
import {
  CHART_FIELDS, CHART_MEASURES, CHART_MEASURE_INFO, CHART_SPLITS, CHART_SPLIT_LABEL, CHART_TYPE_INFO, SERIES_TYPES,
  TOP_CHOICES, allowedTypes, fitChartConfig, formatChartValue, maxCategories, seriesRequired,
  type ChartConfig, type ChartField, type ChartResult, type ChartType,
} from '@/lib/custom-chart'
import { RadarChart } from '@/components/charts/RadarChart'
import { RadialChart } from '@/components/charts/RadialChart'

const muted = { color: 'var(--ink-muted)', margin: 0 } as const

/** A custom chart drawn with the DS charts, or the local radar and radial charts the DS doesn't have yet. */
export function CustomChartView({ config, result, title }: { config: ChartConfig; result: ChartResult; title: string }) {
  const fmt = (v: number) => formatChartValue(config.measure, v)
  // Right after the split or series changes, the last result no longer fits: wait for the new one.
  if (!!result.inPeriod !== (config.split === 'week') || !!result.series !== !!config.series) return null
  if (!result.values.some(v => v !== null)) {
    return <p className="body-sm" style={muted}>No tickets match this chart in the report period. Try another measure, split or filter.</p>
  }
  const name = CHART_MEASURE_INFO[config.measure].label
  const series = result.series && result.matrix
    ? result.series.map((s, i) => ({ name: s.label, values: result.matrix![i], colorIndex: i }))
    : [{ name, values: result.values, colorIndex: 0 }]
  const inPeriod = result.inPeriod?.flatMap((b, i) => (b ? [i] : [])) ?? []
  const percent = CHART_MEASURE_INFO[config.measure].unit === '%'

  switch (config.type) {
    case 'donut':
      return (
        <DonutChart
          title={title}
          hideTitle
          centerLabel={CHART_MEASURE_INFO[config.measure].unit === 'tickets' ? 'tickets' : 'total'}
          formatValue={fmt}
          data={result.labels.map((label, i) => ({ label, value: result.values[i] ?? 0, colorIndex: i })).filter(s => s.value > 0)}
        />
      )
    case 'radial':
      return (
        <RadialChart
          title={title}
          hideTitle
          formatValue={fmt}
          max={percent ? Math.max(100, ...result.values.map(v => v ?? 0)) : undefined}
          data={result.labels.map((label, i) => ({ label, value: result.values[i] }))}
        />
      )
    case 'radar':
      if (result.labels.length < 3) {
        return <p className="body-sm" style={muted}>A radar needs at least 3 categories; this one has {result.labels.length}. Choose bars, or remove a filter.</p>
      }
      return <RadarChart title={title} hideTitle formatValue={fmt} categories={result.labels} series={series} />
    case 'line':
    case 'area':
      return <InteractiveLine title={title} area={config.type === 'area'} result={result} series={series} format={fmt} zero={!percent && CHART_MEASURE_INFO[config.measure].unit === 'tickets'} />
    case 'stacked':
    case 'bar':
      return (
        <BarChart
          title={title}
          hideTitle
          formatValue={fmt}
          categories={result.labels}
          series={series}
          stacked={config.type === 'stacked'}
          orientation={config.split === 'week' ? 'vertical' : 'horizontal'}
          showValues={config.split !== 'week'}
          highlight={config.type === 'bar' && inPeriod.length === 1 ? inPeriod[0] : undefined}
        />
      )
  }
}

/** Lines (or areas) per week; with several series, buttons above the chart show or hide each line. */
function InteractiveLine({ title, area, result, series, format, zero }: {
  title: string
  area: boolean
  result: ChartResult
  series: Array<{ name: string; values: Array<number | null>; colorIndex: number }>
  format: (v: number) => string
  zero: boolean
}) {
  const [hidden, setHidden] = useState<string[]>([])
  const shown = series.filter(s => !hidden.includes(s.name))
  const visible = shown.length ? shown : series
  return (
    <div className="flex flex-col gap-3">
      {series.length > 1 && (
        <ToggleButtonGroup
          type="multiple"
          label="Lines shown"
          size="sm"
          items={series.map(s => ({ value: s.name, label: s.name }))}
          value={visible.map(s => s.name)}
          // Keep at least one line on screen.
          onChange={on => { if (on.length) setHidden(series.map(s => s.name).filter(n => !on.includes(n))) }}
        />
      )}
      <LineChart
        title={title}
        hideTitle
        formatValue={format}
        area={area}
        markers={visible.length > 1 ? 'end' : 'all'}
        zero={zero}
        x={result.keys.map(k => new Date(`${k}T12:00:00Z`))}
        formatX={x => result.labels[result.keys.indexOf((x as Date).toISOString().slice(0, 10))] ?? ''}
        series={visible}
      />
    </div>
  )
}

// ---------------------------------------------------------------- filter options (one fetch per page)

type Options = Record<ChartField, { value: string; label: string }[]>
let optionsPromise: Promise<Options> | null = null

function loadOptions(): Promise<Options> {
  optionsPromise ??= fetch('/api/chart-options')
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: { options: Options }) => d.options)
    .catch(e => { optionsPromise = null; throw e })
  return optionsPromise
}

function useChartOptions() {
  const [options, setOptions] = useState<Options | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    loadOptions().then(o => { if (live) setOptions(o) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [])
  return { options, failed }
}

/** The chart's settings: measure, split, chart type, how many categories, filters. */
export function ChartBuilder({ config, onChange }: { config: ChartConfig; onChange: (next: ChartConfig) => void }) {
  const { options, failed } = useChartOptions()
  const types = allowedTypes(config.measure, config.split)
  // The type always fits the measure and split, and the series the type (see fitChartConfig).
  const set = (patch: Partial<ChartConfig>) => onChange(fitChartConfig({ ...config, ...patch }))
  const unused = CHART_FIELDS.filter(f => !config.filters.some(x => x.field === f))

  function setFilter(i: number, patch: Partial<ChartConfig['filters'][number]>) {
    onChange({ ...config, filters: config.filters.map((f, j) => (j === i ? { ...f, ...patch } : f)) })
  }

  return (
    <div className="flex flex-col gap-4" style={{ borderTop: '1px solid var(--line)', paddingTop: 'var(--space-3)' }}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label="Measure"
          hint={CHART_MEASURE_INFO[config.measure].hint}
          value={config.measure}
          options={CHART_MEASURES.map(m => ({ value: m, label: CHART_MEASURE_INFO[m].label }))}
          onChange={e => set({ measure: e.target.value as ChartConfig['measure'] })}
        />
        <Select
          label="Split by"
          value={config.split}
          options={CHART_SPLITS.map(s => ({ value: s, label: CHART_SPLIT_LABEL[s] }))}
          onChange={e => set({ split: e.target.value as ChartConfig['split'] })}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select
          label="Chart type"
          hint={CHART_TYPE_INFO[config.type].hint}
          value={config.type}
          options={types.map(t => ({ value: t, label: CHART_TYPE_INFO[t].label }))}
          onChange={e => set({ type: e.target.value as ChartType })}
        />
        {SERIES_TYPES.includes(config.type) && (
          <Select
            label="Split each into"
            hint={seriesRequired(config.type) ? 'The parts of each bar.' : `Up to 5 lines, the rest as Other.`}
            value={config.series ?? ''}
            options={[
              ...(seriesRequired(config.type) ? [] : [{ value: '', label: 'Nothing (one series)' }]),
              ...CHART_FIELDS.filter(f => f !== config.split).map(f => ({ value: f, label: CHART_SPLIT_LABEL[f] })),
            ]}
            onChange={e => set({ series: (e.target.value || null) as ChartField | null })}
          />
        )}
        {config.split !== 'week' && (
          <Select
            label="Categories"
            value={String(config.top)}
            options={TOP_CHOICES.map(n => ({ value: String(n), label: `Top ${n}` }))}
            hint={maxCategories(config.type, config.top) < config.top
              ? `${CHART_TYPE_INFO[config.type].label} shows ${maxCategories(config.type, 99)} at most; the rest are grouped as Other.`
              : 'The rest are grouped as Other.'}
            onChange={e => set({ top: Number(e.target.value) })}
          />
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="label">Filters</span>
        {failed && <Alert tone="warning">The filter values couldn’t be loaded. Reload the page to try again.</Alert>}
        {config.filters.length === 0 && <p className="body-sm" style={muted}>All tickets of the report period.</p>}
        {config.filters.map((f, i) => (
          <div key={f.field} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
            <Select
              aria-label="Filter field"
              size="sm"
              value={f.field}
              options={[f.field, ...unused].map(x => ({ value: x, label: CHART_SPLIT_LABEL[x] }))}
              onChange={e => setFilter(i, { field: e.target.value as ChartField, values: [] })}
            />
            <MultiSelect
              aria-label={`${CHART_SPLIT_LABEL[f.field]} is one of`}
              placeholder="Choose values"
              loading={!options && !failed}
              options={options?.[f.field] ?? []}
              value={f.values}
              onChange={values => setFilter(i, { values })}
            />
            <IconButton icon="x" size="sm" label={`Remove the ${CHART_SPLIT_LABEL[f.field].toLowerCase()} filter`}
              onClick={() => onChange({ ...config, filters: config.filters.filter((_, j) => j !== i) })} />
          </div>
        ))}
        {unused.length > 0 && (
          <div>
            <Button variant="ghost" size="sm" iconStart="plus"
              onClick={() => onChange({ ...config, filters: [...config.filters, { field: unused[0], values: [] }] })}>
              Add a filter
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- live results

export type ChartState = { result: ChartResult | null; loading: boolean; error: boolean }

/**
 * Results of the report's chart blocks: what the page loaded with, then recalculated (debounced) whenever a chart's
 * settings change. A new chart block calls `refresh` when it is added.
 */
export function useChartResults(reportId: string, initial: Record<string, ChartResult> | undefined) {
  const [states, setStates] = useState<Record<string, ChartState>>(() =>
    Object.fromEntries(Object.entries(initial ?? {}).map(([id, result]) => [id, { result, loading: false, error: false }])))
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const seq = useRef(new Map<string, number>())

  const refresh = useCallback((id: string, config: ChartConfig, delay = 400) => {
    const n = (seq.current.get(id) ?? 0) + 1
    seq.current.set(id, n)
    clearTimeout(timers.current.get(id))
    setStates(s => ({ ...s, [id]: { result: s[id]?.result ?? null, loading: true, error: false } }))
    timers.current.set(id, setTimeout(async () => {
      try {
        const res = await fetch(`/api/reports/${reportId}/chart`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config }),
        })
        if (!res.ok) throw new Error(String(res.status))
        const { chart } = await res.json() as { chart: ChartResult }
        if (seq.current.get(id) === n) setStates(s => ({ ...s, [id]: { result: chart, loading: false, error: false } }))
      } catch {
        if (seq.current.get(id) === n) setStates(s => ({ ...s, [id]: { result: s[id]?.result ?? null, loading: false, error: true } }))
      }
    }, delay))
  }, [reportId])

  useEffect(() => () => { for (const t of timers.current.values()) clearTimeout(t) }, [])

  return { states, refresh }
}

// ---------------------------------------------------------------- saved chart library

export interface SavedChart { id: string; name: string; config: ChartConfig; createdByName: string; updatedAt: string }

export function useSavedCharts(enabled: boolean) {
  const [charts, setCharts] = useState<SavedChart[] | null>(null)
  useEffect(() => {
    if (!enabled) return
    let live = true
    fetch('/api/saved-charts')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { charts: SavedChart[] }) => { if (live) setCharts(d.charts) })
      .catch(() => { if (live) setCharts([]) })
    return () => { live = false }
  }, [enabled])

  const upsert = useCallback((c: SavedChart) => setCharts(list => {
    const rest = (list ?? []).filter(x => x.id !== c.id)
    return [...rest, c].sort((a, b) => a.name.localeCompare(b.name))
  }), [])
  return { charts, upsert }
}

/** Same chart settings, whatever the order of the filters. */
export function sameChart(a: ChartConfig, b: ChartConfig): boolean {
  const norm = (c: ChartConfig) => JSON.stringify({
    ...c,
    filters: c.filters.filter(f => f.values.length).map(f => ({ field: f.field, values: [...f.values].sort() })).sort((x, y) => x.field.localeCompare(y.field)),
  })
  return norm(a) === norm(b)
}

/** Saves the chart to the library under a name. Mount it only while open, so it starts from `defaultName`. */
export function SaveChartDialog({ defaultName, config, onClose, onSaved }: {
  defaultName: string
  config: ChartConfig
  onClose: () => void
  onSaved: (chart: SavedChart) => void
}) {
  const { toast } = useToast()
  const [name, setName] = useState(defaultName)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    try {
      const res = await fetch('/api/saved-charts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, config }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error ?? 'The chart couldn’t be saved.'); return }
      onSaved(data.chart)
      toast({ tone: 'success', title: 'Chart saved', message: 'It’s in Saved charts, ready for other reports.' })
      onClose()
    } catch {
      setError('Network error. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={() => { if (!busy) onClose() }}
      title="Save this chart?"
      description="Saved charts can be added to any report. The report keeps its own copy of the settings."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={busy}>Save chart</Button>
        </>
      }
    >
      <TextField label="Name" value={name} maxLength={120} error={error ?? undefined} autoFocus
        onChange={e => { setName(e.target.value); setError(null) }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void save() } }} />
    </Dialog>
  )
}
