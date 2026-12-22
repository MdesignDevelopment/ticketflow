'use client'

/**
 * Admin › Settings: the dashboard thresholds, one row per setting with a live preview of what it does.
 * Values are edited with steppers (paired values can't cross), previewed as you go, and saved together from
 * the bar at the bottom. Layout is inline (it doesn't hinge on a stylesheet rebuild).
 */
import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Button, IconButton, useToast } from '@mdesign-solutions/ui'
import { SETTING_DEFS, type SettingKey } from '@/lib/dashboard-settings'
import { formatNumericDateTime } from '@/lib/business-days'
import {
  SHORT_DAYS, ageingPreview, l2Groups, promisePreview, reminderPreview, reopenPreview, returnedPreview, trendPreview,
  type Cell, type Part, type Timeline, type Tone,
} from './previews'
import type { SettingsPreviewData } from './getSettingsPreview'

export interface SettingRowData {
  key: SettingKey
  value: number
  defaultValue: number
  updatedAt: string | null
  updatedBy: string | null
}

type Values = Record<SettingKey, number>
type PreviewKind = 'ageing' | 'reminder' | 'reopen' | 'returned' | 'promise' | 'l2' | 'weeks' | 'none'
interface Item { title: string; sub: string; fields: { key: SettingKey; label: string }[]; preview: PreviewKind }

const SECTIONS: { title: string; sub: string; items: Item[] }[] = [
  {
    title: 'Daily operations',
    sub: 'When tickets count as old, and when reminders and flags go out.',
    items: [
      { title: 'Ticket ageing', sub: 'How open tickets controlled by the team are grouped by age on the dashboard and in alerts.', fields: [{ key: 'agingEdgeLow', label: 'New up to' }, { key: 'agingEdgeHigh', label: 'Old after' }], preview: 'ageing' },
      { title: 'Reminder to partner', sub: 'A ticket waiting for partner input gets a reminder after this long without one.', fields: [{ key: 'reminderAfterDays', label: 'Remind after' }], preview: 'reminder' },
      { title: 'Reopen window', sub: 'A solved ticket can be reopened for this long. After that it is closed for good.', fields: [{ key: 'reopenWindowDays', label: 'Reopenable for' }], preview: 'reopen' },
      { title: 'Back from L2, not answered', sub: 'A ticket returned by L2 is flagged when its status hasn’t changed for longer than this.', fields: [{ key: 'l2ReturnedUnansweredDays', label: 'Flag after' }], preview: 'returned' },
    ],
  },
  {
    title: 'Service promise',
    sub: 'The promise behind every within-promise figure.',
    items: [
      { title: 'First-reply promise', sub: 'Partners hear from us within this many business days. Every promise figure on the dashboards uses it.', fields: [{ key: 'firstReplyPromiseDays', label: 'Promise' }], preview: 'promise' },
    ],
  },
  {
    title: 'L2 escalations',
    sub: 'Age groups for the open L2 queue.',
    items: [
      { title: 'L2 age groups', sub: 'How open escalations are grouped by age on the Escalations tab.', fields: [{ key: 'l2AgeEdgeShort', label: 'Recent under' }, { key: 'l2AgeEdgeLong', label: 'Old over' }], preview: 'l2' },
    ],
  },
  {
    title: 'Escalation review',
    sub: 'How requests for L2 are scored, routed and reviewed.',
    items: [
      { title: 'Evidence thresholds', sub: 'What counts as thin evidence on a request.', fields: [{ key: 'escMinL1Hours', label: 'Minimum L1 work' }, { key: 'escTopicL1Percent', label: 'Topic solved at L1' }, { key: 'escLateDays', label: 'Ticket late after' }], preview: 'none' },
      { title: 'Review and routing', sub: 'How fast requests are reviewed, how many fast-lane requests are sampled, and whether routing is applied.', fields: [{ key: 'escOverdueHours', label: 'Overdue after' }, { key: 'escSampleRatePercent', label: 'Sample rate' }, { key: 'escEnforceRouting', label: 'Enforce routing' }], preview: 'none' },
      { title: 'Contesting a verdict', sub: 'How long an engineer can contest a verdict.', fields: [{ key: 'escContestDays', label: 'Contest window' }], preview: 'none' },
      { title: 'Working day', sub: 'Business hours are counted between these hours, Brussels time, on Belgian business days.', fields: [{ key: 'escDayStartHour', label: 'Starts at' }, { key: 'escDayEndHour', label: 'Ends at' }], preview: 'none' },
    ],
  },
  {
    title: 'Reports',
    sub: 'Defaults for charts on the dashboards and in reports.',
    items: [
      { title: 'Weeks in trend charts', sub: 'How many weeks the weekly charts show, on the dashboards and in new reports.', fields: [{ key: 'trendWeeks', label: 'Show' }], preview: 'weeks' },
    ],
  },
]

const DEF = new Map(SETTING_DEFS.map(d => [d.key as SettingKey, d]))
/** Pairs that must stay apart: [lower, higher]. */
const PAIRS: [SettingKey, SettingKey][] = [['agingEdgeLow', 'agingEdgeHigh'], ['l2AgeEdgeShort', 'l2AgeEdgeLong'], ['escDayStartHour', 'escDayEndHour']]

/** The stepper bounds for `key`, narrowed so a pair can't cross. */
export function bounds(key: SettingKey, v: Values): { min: number; max: number } {
  const d = DEF.get(key)!
  let { min, max } = d as { min: number; max: number }
  for (const [lo, hi] of PAIRS) {
    if (key === lo) max = Math.min(max, v[hi] - 1)
    if (key === hi) min = Math.max(min, v[lo] + 1)
  }
  return { min, max }
}

const toValues = (rows: SettingRowData[]) => Object.fromEntries(rows.map(r => [r.key, r.value])) as Values

// ─── Pieces ──────────────────────────────────────────────────────────────────

const CARD: CSSProperties = {
  padding: 'var(--space-5)', background: 'var(--surface-000)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)',
  display: 'flex', flexDirection: 'column', gap: 'var(--space-4)',
}

const TONE: Record<Tone, CSSProperties> = {
  new: { background: 'var(--tile-teal-subtle)', borderColor: 'color-mix(in oklab, var(--tile-teal) 25%, transparent)', color: 'var(--ink)' },
  blank: { background: 'var(--surface-000)', borderColor: 'var(--line)', color: 'var(--ink)' },
  old: { background: 'var(--status-no-subtle)', borderColor: 'color-mix(in oklab, var(--status-no) 20%, transparent)', color: 'var(--status-no)' },
  mark: { background: 'var(--tile-teal)', borderColor: 'var(--tile-teal)', color: 'var(--on-tile-teal)' },
  after: { background: 'color-mix(in oklab, var(--saffron) 14%, var(--surface-000))', borderColor: 'color-mix(in oklab, var(--saffron) 22%, transparent)', color: 'var(--ink)' },
}

function Sentence({ parts }: { parts: Part[] }) {
  return (
    <p className="body-ui" style={{ margin: 0, color: 'var(--ink)' }}>
      {parts.map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </p>
  )
}

function Swatch({ tone }: { tone: Tone }) {
  return <span aria-hidden="true" style={{ ...TONE[tone], width: 12, height: 12, borderRadius: 2, borderWidth: 1, borderStyle: 'solid', display: 'inline-block', flex: 'none' }} />
}

function Legend({ items }: { items: { tone: Tone; label: string }[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
      {items.map(l => (
        <span key={l.label} className="caption" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink)', fontWeight: 600 }}>
          <Swatch tone={l.tone} />{l.label}
        </span>
      ))}
    </div>
  )
}

/** Business days from a Monday, one cell each, the weekday under it. */
function Days({ cells, label }: { cells: Cell[]; label: string }) {
  return (
    <div role="img" aria-label={label} style={{ display: 'grid', gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))`, gap: 4 }}>
      {cells.map((c, d) => (
        <div key={d} style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 6, minWidth: 0 }}>
          <span className="caption" style={{
            ...TONE[c.tone], height: 28, borderWidth: 1, borderStyle: 'solid', borderRadius: 3, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 600, fontSize: 11, overflow: 'hidden', whiteSpace: 'nowrap',
          }}>{c.text}</span>
          <span className="caption" style={{ color: 'var(--ink-muted)', textAlign: 'center' }}>{SHORT_DAYS[d % 5]}</span>
        </div>
      ))}
    </div>
  )
}

const plain = (parts: Part[]) => parts.map(p => p.text).join('')

function TimelinePreview({ tl, extra }: { tl: Timeline; extra?: ReactNode }) {
  return (
    <>
      <Sentence parts={tl.sentence} />
      <Days cells={tl.cells} label={plain(tl.sentence)} />
      <Legend items={tl.legend} />
      {extra}
    </>
  )
}

function PreviewPanel({ children }: { children: ReactNode }) {
  return (
    <div aria-live="polite" style={{ flex: '1.25 1 420px', background: 'var(--surface-100)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4) var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', minWidth: 0 }}>
      <span className="eyebrow" style={{ textTransform: 'uppercase', color: 'var(--brand-strong)' }}>Preview</span>
      {children}
    </div>
  )
}

function Preview({ kind, v, data }: { kind: PreviewKind; v: Values; data: SettingsPreviewData }) {
  if (kind === 'ageing') return <TimelinePreview tl={ageingPreview(v.agingEdgeLow, v.agingEdgeHigh)} />
  if (kind === 'reminder') return <TimelinePreview tl={reminderPreview(v.reminderAfterDays)} />
  if (kind === 'reopen') return <TimelinePreview tl={reopenPreview(v.reopenWindowDays)} />
  if (kind === 'returned') return <TimelinePreview tl={returnedPreview(v.l2ReturnedUnansweredDays)} />
  if (kind === 'promise') {
    const p = promisePreview(v.firstReplyPromiseDays)
    return (
      <TimelinePreview tl={p} extra={
        <p className="body-sm" style={{ margin: 0, paddingTop: 'var(--space-3)', borderTop: '1px solid var(--line)', color: 'var(--ink-muted)' }}>
          Dashboard label: <strong style={{ color: 'var(--ink)' }}>{p.label}</strong>
        </p>
      } />
    )
  }
  if (kind === 'l2') {
    const g = l2Groups(v.l2AgeEdgeShort, v.l2AgeEdgeLong, data.l2Ages)
    const seg = (w: number, tone: Tone) => <div style={{ ...TONE[tone], width: `${w}%`, borderWidth: 1, borderStyle: 'solid', borderRadius: 2 }} />
    return (
      <>
        <Sentence parts={g.sentence} />
        <div>
          <div role="img" aria-label={plain(g.sentence)} style={{ display: 'flex', gap: 3, height: 28 }}>
            {seg(g.segments[0], 'new')}{seg(g.segments[1], 'blank')}{seg(g.segments[2], 'old')}
          </div>
          <div className="caption" style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-muted)', marginTop: 6 }}>
            <span>0</span><span>{g.scale} business days</span>
          </div>
        </div>
        <p className="body-sm" style={{ margin: 0, color: 'var(--ink)' }}>
          Today: <strong>{g.today.recent}</strong> recent · <strong>{g.today.between}</strong> in between · <strong>{g.today.old}</strong> old, of {g.today.open} open.
        </p>
      </>
    )
  }
  const w = trendPreview(v.trendWeeks, data.weeks)
  const max = Math.max(1, ...w.weeks.map(x => x.received))
  return (
    <>
      <Sentence parts={w.sentence} />
      <div role="img" aria-label={`${plain(w.sentence)} ${w.weeks.map(x => `${x.label}: ${x.received}`).join(', ')}`}
        style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 72, borderBottom: '1px solid var(--line-strong)' }}>
        {w.weeks.map(x => (
          <div key={x.id} title={`${x.label}: ${x.received} tickets`} style={{ flex: 1, minWidth: 1, height: `${Math.max(2, (x.received / max) * 100)}%`, background: 'var(--chart-1)' }} />
        ))}
      </div>
      {w.weeks.length > 0 && (
        <div className="caption" style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-muted)' }}>
          <span>{w.weeks[0].label}</span><span>{w.weeks[w.weeks.length - 1].label}</span>
        </div>
      )}
    </>
  )
}

/** − value + unit, with the value as a spin button (arrow keys, Home / End). */
function Stepper({ id, label, value, min, max, unit, error, disabled, onChange }: {
  id: string; label: string; value: number; min: number; max: number; unit: string; error?: string; disabled: boolean
  onChange: (v: number) => void
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)))
  const onKey = (e: KeyboardEvent) => {
    const next = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? value + 1
      : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? value - 1
      : e.key === 'PageUp' ? value + 5 : e.key === 'PageDown' ? value - 5
      : e.key === 'Home' ? min : e.key === 'End' ? max : null
    if (next == null) return
    e.preventDefault()
    set(next)
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span id={`${id}-label`} className="label" style={{ color: 'var(--ink)' }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <IconButton icon="minus" label={`Decrease ${label}`} variant="secondary" disabled={disabled || value <= min} onClick={() => set(value - 1)} />
        <span
          role="spinbutton" tabIndex={disabled ? -1 : 0} aria-labelledby={`${id}-label`} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}
          aria-valuetext={`${value} ${unit}`} aria-invalid={!!error} onKeyDown={onKey}
          className="data" style={{ minWidth: '3ch', textAlign: 'center', fontSize: 20, lineHeight: '28px', color: 'var(--ink)', borderRadius: 'var(--radius-sm)', outlineOffset: 2 }}
        >
          {value}
        </span>
        <IconButton icon="plus" label={`Increase ${label}`} variant="secondary" disabled={disabled || value >= max} onClick={() => set(value + 1)} />
        <span className="body-sm" style={{ color: 'var(--ink-muted)' }}>{unit}</span>
      </div>
      {error && <span className="body-sm" role="alert" style={{ color: 'var(--status-no)' }}>{error}</span>}
    </div>
  )
}

// ─── The form ────────────────────────────────────────────────────────────────

export default function SettingsForm({ initialRows, preview }: { initialRows: SettingRowData[]; preview: SettingsPreviewData }) {
  const { toast } = useToast()
  const [rows, setRows] = useState(initialRows)
  const [draft, setDraft] = useState<Values>(() => toValues(initialRows))
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [saving, setSaving] = useState(false)

  const saved = toValues(rows)
  const rowByKey = new Map(rows.map(r => [r.key, r]))
  const changed = (Object.keys(draft) as SettingKey[]).filter(k => draft[k] !== saved[k])
  const dirty = changed.length > 0

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const setValue = (key: SettingKey, value: number) => {
    setDraft(d => ({ ...d, [key]: value }))
    setErrors(e => ({ ...e, [key]: undefined }))
  }

  async function save() {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: Object.fromEntries(changed.map(k => [k, draft[k]])) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data.errors) setErrors(data.errors)
        toast({ tone: 'danger', title: 'Settings not saved', message: data.errors ? 'Check the highlighted fields.' : (data.error ?? 'Something went wrong. Try again.') })
        return
      }
      setRows(data.rows)
      setDraft(toValues(data.rows))
      setErrors({})
      toast({ tone: 'success', title: 'Settings saved', message: 'They apply from the next page load.' })
    } catch {
      toast({ tone: 'danger', title: 'Settings not saved', message: 'Network error. Try again.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      {SECTIONS.map(section => (
        <section key={section.title} style={CARD} aria-labelledby={`sec-${section.title}`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <h2 id={`sec-${section.title}`} className="heading-md" style={{ margin: 0, color: 'var(--ink)' }}>{section.title}</h2>
            <p className="body-sm" style={{ margin: 0, color: 'var(--ink-muted)' }}>{section.sub}</p>
          </div>
          {section.items.map((item, i) => (
            // Controls and preview side by side (the preview a little wider), stacked when there's no room.
            <div key={item.title} style={{
              display: 'flex', flexWrap: 'wrap', gap: 'var(--space-5)', alignItems: 'flex-start',
              paddingTop: 'var(--space-4)', borderTop: i ? '1px solid var(--line)' : undefined,
            }}>
              <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', minWidth: 0 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                  <h3 className="heading-sm" style={{ margin: 0, color: 'var(--ink)' }}>{item.title}</h3>
                  <p className="body-sm" style={{ margin: 0, color: 'var(--ink-muted)' }}>{item.sub}</p>
                </div>
                {item.fields.map(f => {
                  const def = DEF.get(f.key)!
                  const row = rowByKey.get(f.key)
                  const { min, max } = bounds(f.key, draft)
                  const notDefault = draft[f.key] !== def.defaultValue
                  return (
                    <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <Stepper id={f.key} label={f.label} value={draft[f.key]} min={min} max={max} unit={def.unit} error={errors[f.key]}
                        disabled={saving} onChange={v => setValue(f.key, v)} />
                      {(row?.updatedAt || notDefault) && (
                        <span className="caption" style={{ color: 'var(--ink-muted)', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'baseline' }}>
                          {row?.updatedAt && <span>Changed by {row.updatedBy ?? 'unknown'} on {formatNumericDateTime(new Date(row.updatedAt))}</span>}
                          {notDefault && (
                            <button type="button" onClick={() => setValue(f.key, Math.min(max, Math.max(min, def.defaultValue)))} disabled={saving}
                              style={{ appearance: 'none', background: 'none', border: 0, padding: 0, font: 'inherit', color: 'var(--brand-strong)', textDecoration: 'underline', cursor: 'pointer' }}>
                              Use default ({def.defaultValue})
                            </button>
                          )}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
              {item.preview !== 'none' && <PreviewPanel><Preview kind={item.preview} v={draft} data={preview} /></PreviewPanel>}
            </div>
          ))}
        </section>
      ))}

      {/* Save bar: stays at the bottom of the screen while scrolling. */}
      <div style={{
        position: 'sticky', bottom: 0, zIndex: 5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)',
        padding: 'var(--space-3) 0', background: 'var(--surface-100)', borderTop: '1px solid var(--line)',
      }}>
        <span className="body-sm" aria-live="polite" style={{ color: dirty ? 'var(--ink)' : 'var(--ink-muted)', fontWeight: dirty ? 600 : 400 }}>
          {dirty ? `${changed.length} unsaved ${changed.length === 1 ? 'change' : 'changes'}.` : 'No unsaved changes.'}
        </span>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={() => { setDraft(saved); setErrors({}) }} disabled={!dirty || saving}>Discard</Button>
          <Button variant="primary" iconStart="check" onClick={save} loading={saving} disabled={!dirty || saving}>Save changes</Button>
        </div>
      </div>
    </div>
  )
}
