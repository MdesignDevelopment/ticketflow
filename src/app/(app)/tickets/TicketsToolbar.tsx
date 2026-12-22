'use client'

import { Fragment, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Badge, Button, DatePicker, IconButton, Popover, SearchField, Select, Spinner, Tag, TagGroup } from '@mdesign-solutions/ui'
import { MultiSelect } from '@/components/ui/MultiSelect'

export interface FilterField {
  key: 'status' | 'partner' | 'subcontractor' | 'popZone' | 'urgency' | 'canUserSolve' | 'engineerFilter' | 'startDate'
  label: string
  /** 'multi' (default): several values. 'dateRange': a from/to pair. */
  type?: 'multi' | 'dateRange'
  options: { value: string; label: string }[]
}

interface Props {
  fields: FilterField[]
  /** Current non-empty URL params. */
  params: Record<string, string>
  isAdmin: boolean
  ownEngineerId: string
  effectiveEngineerId?: string
}

const SEARCH_DEBOUNCE_MS = 300
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 'yyyy-mm-dd' -> a local Date (null when empty or invalid). */
function toDate(ymd: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd ?? '')
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}
function toYmd(d: Date | null): string {
  if (!d) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function fmtDay(ymd: string): string {
  const d = toDate(ymd)
  return d ? `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : ymd
}

type Changes = Record<string, string | null>

interface Chip {
  id: string
  label: string
  changes: Changes
}

export default function TicketsToolbar({ fields, params, isAdmin, ownEngineerId, effectiveEngineerId }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  /** The current URL with `changes` applied (null deletes), `page` dropped. */
  function hrefWith(changes: Changes) {
    const merged: Record<string, string> = { ...params }
    delete merged.page
    for (const [k, v] of Object.entries(changes)) {
      if (v) merged[k] = v
      else delete merged[k]
    }
    const qs = new URLSearchParams(merged).toString()
    return qs ? `/tickets?${qs}` : '/tickets'
  }
  const go = (changes: Changes, mode: 'push' | 'replace' = 'push') =>
    startTransition(() => (mode === 'push' ? router.push(hrefWith(changes)) : router.replace(hrefWith(changes))))

  /* ------------------------------------------------------------ search */
  const urlQ = params.q ?? ''
  const [text, setText] = useState(urlQ)
  const [seenQ, setSeenQ] = useState(urlQ)
  const [lastPushed, setLastPushed] = useState(urlQ)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  // The URL changed: follow it unless it is just our own last push (don't clobber typing).
  if (urlQ !== seenQ) {
    setSeenQ(urlQ)
    if (urlQ !== lastPushed) {
      setText(urlQ)
      setLastPushed(urlQ)
    }
  }

  function pushSearch(value: string, mode: 'push' | 'replace' = 'replace') {
    if (timer.current) clearTimeout(timer.current)
    const v = value.trim()
    if (v === (params.q ?? '')) return
    setLastPushed(v)
    go({ q: v || null }, mode)
  }

  function onSearchChange(value: string) {
    setText(value)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => pushSearch(value), SEARCH_DEBOUNCE_MS)
  }

  /* ------------------------------------------------------------- chips */
  const splitList = (v?: string) => (v ?? '').split(',').map(x => x.trim()).filter(Boolean)
  const valueOf = (key: FilterField['key']): string[] => {
    if (key === 'startDate') {
      // Positional [from, to]; [] when the param is absent or both parts are empty.
      if (!params.startDate) return []
      const [from = '', to = ''] = params.startDate.split(',').map(x => x.trim())
      return from || to ? [from, to] : []
    }
    return splitList(key === 'engineerFilter' ? effectiveEngineerId : params[key])
  }
  const isComplete = (key: string, values: string[]) =>
    !!key && (fields.find(f => f.key === key)?.type === 'dateRange' ? !!(values[0] || values[1]) : values.length > 0)
  const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000')

  const chips: Chip[] = []
  for (const f of fields) {
    const v = valueOf(f.key)
    if (!v.length) continue
    let label: string
    if (f.type === 'dateRange') {
      label = v[0] && v[1] ? `${fmtDay(v[0])} – ${fmtDay(v[1])}` : v[0] ? `from ${fmtDay(v[0])}` : `until ${fmtDay(v[1])}`
    } else {
    const labels = v.map(x => f.options.find(o => o.value === x)?.label ?? x)
    label = labels.slice(0, 2).join(', ') + (labels.length > 2 ? ` +${labels.length - 2}` : '')
    }
    let changes: Changes = { [f.key]: null }
    if (f.key === 'engineerFilter' && !isAdmin) changes = { engineerFilter: 'all' }
    if (f.key === 'canUserSolve' && v.length === 1 && v[0] === 'UNKNOWN' && !params.partnerUnknown && !params.invalidCombo) changes = { canUserSolve: null, mine: null }
    chips.push({ id: f.key, label: `${f.label}: ${label}`, changes })
  }
  if (params.partnerUnknown === '1')
    chips.push({ id: 'partnerUnknown', label: 'Partner or subcontractor: Unknown', changes: { partnerUnknown: null, mine: null } })
  if (params.invalidCombo === '1')
    chips.push({ id: 'invalidCombo', label: 'Invalid subcontractor/partner combo', changes: { invalidCombo: null, mine: null } })

  const clearAll = () => {
    const keep: Record<string, string> = {}
    if (params.sort) keep.sort = params.sort
    if (params.dir) keep.dir = params.dir
    if (!isAdmin) keep.engineerFilter = ownEngineerId
    const qs = new URLSearchParams(keep).toString()
    setText('')
    setLastPushed('')
    if (timer.current) clearTimeout(timer.current)
    startTransition(() => router.push(qs ? `/tickets?${qs}` : '/tickets'))
  }

  /* ------------------------------------------------------- filter popover */
  interface Row { id: number; key: string; values: string[] }
  // Stable row ids, so removing a middle row doesn't hand its controls' state to the next row.
  const nextRowId = useRef(1)
  const newRow = (key = '', values: string[] = []): Row => ({ id: nextRowId.current++, key, values })
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<Row[]>(() => [{ id: 0, key: '', values: [] }])

  function onOpenChange(next: boolean) {
    if (next) {
      const active = fields.filter(f => valueOf(f.key).length).map(f => newRow(f.key, valueOf(f.key)))
      setRows(active.length ? active : [newRow()])
    }
    setOpen(next)
  }

  const patchRow = (i: number, patch: Partial<Row>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const removeRow = (i: number) => setRows(rs => (rs.length === 1 ? [newRow()] : rs.filter((_, j) => j !== i)))
  const usedKeys = rows.map(r => r.key).filter(Boolean)
  const last = rows[rows.length - 1]
  const canAddRow = usedKeys.length < fields.length && isComplete(last.key, last.values)

  /** One change set: complete rows set their param; fields active at open without a complete row are removed. */
  function buildChanges(): Changes {
    const changes: Changes = {}
    const complete = rows.filter(r => isComplete(r.key, r.values))
    for (const r of complete) {
      const current = valueOf(r.key as FilterField['key'])
      const isRange = fields.find(f => f.key === r.key)?.type === 'dateRange'
      const same = isRange ? r.values.join(',') === current.join(',') : sameSet(r.values, current)
      if (!same) changes[r.key] = r.values.join(',')
    }
    for (const f of fields) {
      if (valueOf(f.key).length && !complete.some(r => r.key === f.key)) {
        Object.assign(changes, chips.find(c => c.id === f.key)?.changes ?? { [f.key]: null })
      }
    }
    return changes
  }
  const pendingChanges = buildChanges()
  const hasChanges = Object.keys(pendingChanges).length > 0

  function apply() {
    if (!hasChanges) return
    setOpen(false)
    go(pendingChanges)
  }

  const count = chips.length
  // An engineer's own-tickets default is not something to clear: "Clear all" would land on the same page.
  const isDefaultChip = (c: Chip) => c.id === 'engineerFilter' && !isAdmin && effectiveEngineerId === ownEngineerId
  const canClear = chips.some(c => !isDefaultChip(c))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full min-w-[220px] flex-1 sm:max-w-md">
          <SearchField
            size="md"
            aria-label="Search tickets"
            placeholder="Search ticket ID, description, partner or pop zone…"
            value={text}
            onChange={onSearchChange}
            onSearch={v => pushSearch(v)}
            onClear={() => pushSearch('')}
          />
        </div>

        <Popover
          open={open}
          onOpenChange={onOpenChange}
          title="Add filter"
          width="min(720px, calc(100vw - 32px))"
          placement="bottom-start"
          trigger={
            <Button
              variant="secondary"
              iconStart="filter"
              aria-label={count ? `Filter, ${count} active` : 'Filter'}
            >
              Filter{count > 0 && <> <Badge variant="teal">{count}</Badge></>}
            </Button>
          }
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button variant="primary" disabled={!hasChanges} onClick={apply}>Apply filters</Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="tf-filter-builder grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-center gap-2">
              <span className="label" style={{ color: 'var(--ink-muted)' }} aria-hidden="true">Filter by</span>
              <span className="label" style={{ color: 'var(--ink-muted)' }} aria-hidden="true">Value</span>
              <span className="w-8" aria-hidden="true" />
              {rows.map((row, i) => {
                const field = fields.find(f => f.key === row.key)
                const n = i + 1
                return (
                  <Fragment key={row.id}>
                    <Select
                      size="sm"
                      aria-label={`Filter by, row ${n}`}
                      value={row.key}
                      placeholder="Choose a field"
                      options={fields.filter(f => f.key === row.key || !usedKeys.includes(f.key)).map(f => ({ value: f.key, label: f.label }))}
                      onChange={e => patchRow(i, { key: e.target.value, values: [] })}
                    />
                    {!field && (
                      <Select size="sm" aria-label={`Value, row ${n}`} disabled value="" placeholder="Choose a field first" options={[]} />
                    )}
                    {field && field.type === 'dateRange' && (
                      // tf-sr-label: the screen-reader-only label must not push the input down.
                      <div className="tf-sr-label min-w-0">
                        <DatePicker
                          key={field.key}
                          mode="range"
                          size="sm"
                          locale="en-GB"
                          label={<span className="sr-only">{`${field.label} range`}</span>}
                          value={{ start: toDate(row.values[0]), end: toDate(row.values[1]) }}
                          onChange={r => patchRow(i, { values: [toYmd(r.start), toYmd(r.end)] })}
                        />
                      </div>
                    )}
                    {field && field.type !== 'dateRange' && (
                      <MultiSelect
                        size="sm"
                        key={field.key}
                        aria-label={`Value for ${field.label}`}
                        placeholder="Choose values"
                        maxChips={2}
                        value={row.values}
                        options={field.options}
                        onChange={vals => patchRow(i, { values: vals })}
                      />
                    )}
                    <IconButton icon="trash-2" size="sm" variant="ghost" label={`Remove filter row ${n}`} onClick={() => removeRow(i)} />
                  </Fragment>
                )
              })}
            </div>
            <div>
              <Button
                variant="ghost"
                size="sm"
                iconStart="plus"
                disabled={!canAddRow}
                onClick={() => setRows(rs => [...rs, newRow()])}
              >
                Add filter
              </Button>
            </div>
          </div>
        </Popover>

        {canClear && <Button variant="ghost" size="sm" onClick={clearAll}>Clear all</Button>}

        {pending && <Spinner size="sm" label="Updating results" />}
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <TagGroup label="Active filters" labelHidden>
            {chips.map(c => (
              <Tag key={c.id} size="sm" removeLabel="Remove filter" onRemove={() => go(c.changes)}>
                {c.label}
              </Tag>
            ))}
          </TagGroup>
        </div>
      )}
    </div>
  )
}
