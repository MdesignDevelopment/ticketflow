'use client'

import { useRef, useState, type ReactNode } from 'react'
import { Alert, Button, Card, EmptyState, FileDrop, Icon, IconButton, Spinner, TextField, TilePattern, useToast } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import ReportEditor from '@/components/editor/ReportEditor'
import ReportHtml from '@/components/editor/ReportHtml'
import { isReportHtmlEmpty } from '@/lib/report-html'
import { reportImageProblem, uploadReportImage } from '@/components/editor/uploadReportImage'
import { FIGURE_BLOCKS, standardBlocks, type FigureBlockId, type ReportBlock } from '@/lib/report-blocks'
import { isFigureEmpty } from '@/lib/report-figure-state'
import { formatShortRange } from '@/lib/report-frames'
import type { ReportSnapshot } from '@/lib/report-snapshot'
import { DEFAULT_CHART, chartSummary, defaultChartTitle, isChartEmpty, type ChartConfig, type ChartResult } from '@/lib/custom-chart'
import { FIGURE_META, figureView, periodNoun, type Period, type PeriodNoun } from './ReportFigures'
import {
  ChartBuilder, CustomChartView, SaveChartDialog, sameChart, useChartResults, useSavedCharts,
  type ChartState, type SavedChart,
} from './CustomChart'

type FreeBlockType = 'heading' | 'text' | 'image' | 'page_break'

const ADD_ITEMS: { type: FreeBlockType; label: string }[] = [
  { type: 'heading', label: 'Heading' },
  { type: 'text', label: 'Text' },
  { type: 'image', label: 'Image' },
  { type: 'page_break', label: 'Page break' },
]

const muted = { color: 'var(--ink-muted)', margin: 0 } as const

function newBlock(type: FreeBlockType): ReportBlock {
  const id = crypto.randomUUID()
  switch (type) {
    case 'heading': return { id, type: 'heading', text: '' }
    case 'text': return { id, type: 'text', html: '' }
    case 'image': return { id, type: 'image', src: '', alt: '', width: 0, height: 0 }
    case 'page_break': return { id, type: 'page_break' }
  }
}

function eyebrowFor(block: ReportBlock, noun: PeriodNoun): string {
  switch (block.type) {
    case 'heading': return 'Heading'
    case 'text': return block.title ? 'Notes' : 'Text'
    case 'image': return 'Image'
    case 'page_break': return 'Page break'
    case 'figure': return FIGURE_META[block.figureId].eyebrow(noun)
    case 'chart': return 'Custom chart'
  }
}

function outlineLabel(block: ReportBlock, noun: PeriodNoun): string {
  switch (block.type) {
    case 'heading': return block.text.trim() || 'Heading'
    case 'text': return block.title || 'Text'
    case 'image': return block.alt.trim() || 'Image'
    case 'page_break': return 'Page break'
    case 'figure': return FIGURE_META[block.figureId].outline(noun)
    case 'chart': return block.title || defaultChartTitle(block.chart)
  }
}

const blockDomId = (id: string) => `block-${id}`

/** Card eyebrow in the mockup's sentence case (the DS eyebrow is uppercase by default). */
const eyebrowText = (children: ReactNode) => <span style={{ textTransform: 'none' }}>{children}</span>

function revealBlock(id: string) {
  requestAnimationFrame(() => document.getElementById(blockDomId(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

type ChartBlock = Extract<ReportBlock, { type: 'chart' }>

/** What a chart block needs from the editor: its live result and the shared library. */
interface ChartKit {
  state: ChartState | undefined
  open: boolean
  setOpen: (open: boolean) => void
  library: SavedChart[] | null
  onConfig: (config: ChartConfig) => void
  onSaved: (chart: SavedChart) => void
}

export default function ReportBlocksEditor({ reportId, blocks, onChange, figures, period, canEdit, mainFooter, asideFooter }: {
  reportId: string
  blocks: ReportBlock[]
  onChange: (blocks: ReportBlock[]) => void
  figures: ReportSnapshot | null
  period: Period
  canEdit: boolean
  mainFooter?: ReactNode
  asideFooter?: ReactNode
}) {
  const noun = periodNoun(period)
  const weeks = figures?.weeks.length ?? 12
  const used = new Set(blocks.flatMap(b => (b.type === 'figure' ? [b.figureId] : [])))
  const hasDemand = used.has('demand')

  const { states: chartStates, refresh: refreshChart } = useChartResults(reportId, figures?.charts)
  const { charts: library, upsert: upsertSaved } = useSavedCharts(canEdit)
  const [openCharts, setOpenCharts] = useState<Set<string>>(new Set())
  const setChartOpen = (id: string, open: boolean) => setOpenCharts(s => {
    const next = new Set(s)
    if (open) next.add(id)
    else next.delete(id)
    return next
  })

  const add = (block: ReportBlock) => { onChange([...blocks, block]); revealBlock(block.id) }
  function addChart(saved?: SavedChart) {
    const id = crypto.randomUUID()
    const config = saved?.config ?? DEFAULT_CHART
    add(saved
      ? { id, type: 'chart', chart: config, title: saved.name, savedChartId: saved.id }
      : { id, type: 'chart', chart: config })
    refreshChart(id, config, 0)
    if (!saved) setChartOpen(id, true)
  }
  function chartKit(block: ChartBlock): ChartKit {
    return {
      state: chartStates[block.id],
      open: openCharts.has(block.id),
      setOpen: open => setChartOpen(block.id, open),
      library,
      onConfig: config => { update(block.id, { chart: config }); refreshChart(block.id, config) },
      onSaved: chart => { upsertSaved(chart); update(block.id, { savedChartId: chart.id }) },
    }
  }
  const addFigure = (figureId: FigureBlockId) => { if (!used.has(figureId)) add({ id: crypto.randomUUID(), type: 'figure', figureId }) }
  const update = (id: string, patch: Partial<ReportBlock>) => onChange(blocks.map(b => (b.id === id ? ({ ...b, ...patch } as ReportBlock) : b)))
  const remove = (id: string) => onChange(blocks.filter(b => b.id !== id))
  function move(from: number, to: number) {
    if (to < 0 || to >= blocks.length || from === to) return
    const next = blocks.slice()
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onChange(next)
  }

  const empty = blocks.length === 0

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="flex min-w-0 flex-col gap-6">
        {empty && canEdit && (
          <>
            <StartCard onStandard={() => onChange(standardBlocks())} />
            <FigurePicker period={period} noun={noun} weeks={weeks} onAdd={addFigure} />
          </>
        )}
        {empty && !canEdit && <EmptyState title="Nothing on this report yet" pattern={false}>No blocks were added to this report.</EmptyState>}
        {blocks.map((block, i) => (
          <BlockCard
            key={block.id}
            block={block}
            index={i}
            total={blocks.length}
            noun={noun}
            figures={figures}
            period={period}
            hasDemand={hasDemand}
            canEdit={canEdit}
            chart={block.type === 'chart' ? chartKit(block) : undefined}
            onUpdate={patch => update(block.id, patch)}
            onRemove={() => remove(block.id)}
            onMove={dir => move(i, i + dir)}
          />
        ))}
        {mainFooter}
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-4" aria-label="Report outline and blocks">
        <OutlinePanel blocks={blocks} noun={noun} figures={figures} chartStates={chartStates} canEdit={canEdit} onMove={move} />
        {canEdit && (
          <Card>
            <div className="flex flex-col gap-3">
              <h2 className="label" style={{ margin: 0 }}>Add a block</h2>
              <div className="grid grid-cols-2 gap-2">
                {ADD_ITEMS.map(item => (
                  <Button key={item.type} variant="secondary" size="sm" iconStart="plus" onClick={() => add(newBlock(item.type))}>
                    {item.label}
                  </Button>
                ))}
                <Button variant="secondary" size="sm" iconStart="chart-column" className="col-span-2" onClick={() => addChart()}>
                  Custom chart
                </Button>
              </div>
              {library && library.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="caption" style={{ ...muted, fontWeight: 600 }}>Saved charts</h3>
                  {library.map(c => (
                    <Button key={c.id} variant="secondary" size="sm" iconStart="plus" className="justify-start" onClick={() => addChart(c)}>
                      {c.name}
                    </Button>
                  ))}
                  <p className="caption" style={muted}><AppLink href="/admin/reporting?tab=charts">Manage saved charts</AppLink></p>
                </div>
              )}
              {empty ? (
                <p className="body-sm" style={muted}>Figure blocks are on the left.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  <h3 className="caption" style={{ ...muted, fontWeight: 600 }}>Figures not in this report</h3>
                  {FIGURE_BLOCKS.every(f => used.has(f)) ? (
                    <p className="body-sm" style={muted}>All figure blocks are in this report.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {FIGURE_BLOCKS.filter(f => !used.has(f)).map(f => (
                        <Button key={f} variant="secondary" size="sm" iconStart="plus" className="justify-start" onClick={() => addFigure(f)}>
                          {FIGURE_META[f].outline(noun)}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        )}
        {asideFooter}
      </aside>
    </div>
  )
}

function StartCard({ onStandard }: { onStandard: () => void }) {
  return (
    <Card>
      <div className="flex flex-col gap-6 py-2 sm:flex-row sm:items-center sm:gap-8 sm:px-4">
        <TilePattern cols={3} rows={2} module={40} hero={[1, 0]} className="flex-none" />
        <div className="flex min-w-0 flex-col gap-3">
          <p className="eyebrow" style={{ ...muted, color: 'var(--brand-strong)', letterSpacing: '0.2em' }}>Start this report</p>
          <h2 className="heading-md" style={{ margin: 0 }}>Nothing on this report yet</h2>
          <p className="body-ui" style={{ margin: 0 }}>
            Start with the standard weekly report: all four figure blocks in the usual order, plus a notes block for your
            comments. You can remove or reorder any of them afterwards.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
            <Button variant="primary" iconStart="layers" onClick={onStandard}>Add standard report</Button>
            <span className="body-sm" style={muted}>or pick blocks one by one below</span>
          </div>
        </div>
      </div>
    </Card>
  )
}

function FigurePicker({ period, noun, weeks, onAdd }: {
  period: Period
  noun: PeriodNoun
  weeks: number
  onAdd: (id: FigureBlockId) => void
}) {
  return (
    <section aria-labelledby="figure-picker-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="figure-picker-h" className="heading-sm" style={{ margin: 0 }}>Figures</h2>
        <p className="body-sm" style={muted}>Calculated from tickets for {formatShortRange(period.fromDay, period.toDay)}</p>
      </div>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {FIGURE_BLOCKS.map(id => {
          const meta = FIGURE_META[id]
          const question = meta.question(noun)
          return (
            <li key={id} className="flex">
              <Card
                className="w-full"
                eyebrow={<span className="inline-flex items-center gap-2" style={{ textTransform: 'none' }}><Icon name={meta.icon} size={18} aria-hidden />{meta.eyebrow(noun)}</span>}
              >
                <div className="flex h-full flex-col items-start gap-2">
                  <h3 style={{ margin: 0, font: 'var(--text-body, 400 17px/26px var(--font-text))', fontWeight: 600 }}>{question}</h3>
                  <p className="body-sm" style={muted}>{meta.description(noun, weeks)}</p>
                  <div className="mt-auto pt-2">
                    <Button variant="secondary" size="sm" iconStart="plus" aria-label={`Add ${meta.outline(noun)}`} onClick={() => onAdd(id)}>Add</Button>
                  </div>
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function OutlinePanel({ blocks, noun, figures, chartStates, canEdit, onMove }: {
  blocks: ReportBlock[]
  noun: PeriodNoun
  figures: ReportSnapshot | null
  chartStates: Record<string, ChartState>
  canEdit: boolean
  onMove: (from: number, to: number) => void
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)
  const count = blocks.length

  function endDrag() { setDragFrom(null); setDragOver(null) }

  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="label" style={{ margin: 0 }}>Outline</h2>
          <p className="body-sm" style={muted}>{count} {count === 1 ? 'block' : 'blocks'}</p>
        </div>
        {count === 0 ? (
          <div className="flex flex-col gap-1" style={{ border: '1px dashed var(--line-strong)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-3)' }}>
            <p className="label" style={{ margin: 0 }}>No blocks yet</p>
            <p className="body-sm" style={muted}>Blocks you add show here. Drag them into the order you want.</p>
          </div>
        ) : (
          <>
            <ol className="flex flex-col" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {blocks.map((block, i) => {
                const label = outlineLabel(block, noun)
                const chartResult = block.type === 'chart' ? chartStates[block.id]?.result : null
                const dim = (block.type === 'figure' && !!figures && isFigureEmpty(block.figureId, figures))
                  || (!!chartResult && isChartEmpty(chartResult))
                const isOver = dragOver === i && dragFrom !== null && dragFrom !== i
                return (
                  <li
                    key={block.id}
                    draggable={canEdit}
                    onDragStart={e => { setDragFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', block.id) }}
                    onDragOver={e => { if (dragFrom === null) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOver(i) }}
                    onDrop={e => { e.preventDefault(); if (dragFrom !== null) onMove(dragFrom, i); endDrag() }}
                    onDragEnd={endDrag}
                    className="flex items-center gap-2"
                    style={{
                      minHeight: 32,
                      opacity: dragFrom === i ? 0.5 : 1,
                      boxShadow: isOver ? `inset 0 ${dragFrom! < i ? -2 : 2}px 0 var(--brand-strong)` : undefined,
                      cursor: canEdit ? 'grab' : undefined,
                    }}
                  >
                    {canEdit && <Icon name="menu" size={16} aria-hidden style={{ color: 'var(--ink-muted)', flex: 'none' }} />}
                    <span className="body-sm" style={{ ...muted, minWidth: '1.25rem', flex: 'none', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</span>
                    <a
                      href={`#${blockDomId(block.id)}`}
                      className="body-sm min-w-0 flex-1 truncate"
                      style={{ color: dim ? 'var(--ink-muted)' : 'var(--ink)', textDecoration: 'none' }}
                      title={dim ? `${label}: no data this period, left out of the PDF` : label}
                    >
                      {label}
                    </a>
                    {canEdit && (
                      <span className="flex flex-none items-center">
                        <IconButton icon="arrow-up" size="sm" label={`Move ${label} up`} disabled={i === 0} onClick={() => onMove(i, i - 1)} />
                        <IconButton icon="arrow-down" size="sm" label={`Move ${label} down`} disabled={i === count - 1} onClick={() => onMove(i, i + 1)} />
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
            {canEdit && (
              <p className="caption" style={muted}>
                Drag a block, or use the arrows, to change its place in the report. Greyed-out blocks have no data this
                period and are left out of the PDF.
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

function BlockCard({ block, index, total, noun, figures, period, hasDemand, canEdit, chart, onUpdate, onRemove, onMove }: {
  block: ReportBlock
  chart?: ChartKit
  index: number
  total: number
  noun: PeriodNoun
  figures: ReportSnapshot | null
  period: Period
  hasDemand: boolean
  canEdit: boolean
  onUpdate: (patch: Partial<ReportBlock>) => void
  onRemove: () => void
  onMove: (dir: -1 | 1) => void
}) {
  const label = outlineLabel(block, noun)
  const titleId = `${blockDomId(block.id)}-title`
  const actions = canEdit ? (
    <>
      <IconButton icon="arrow-up" size="sm" label={`Move ${label} up`} disabled={index === 0} onClick={() => onMove(-1)} />
      <IconButton icon="arrow-down" size="sm" label={`Move ${label} down`} disabled={index === total - 1} onClick={() => onMove(1)} />
      <IconButton icon="x" size="sm" label={`Remove ${label}`} onClick={onRemove} />
    </>
  ) : undefined

  let title: ReactNode = null
  /** The figure's standard question, when the author hasn't renamed the block. */
  let defaultTitle = ''
  let lede: ReactNode = null
  let aside: ReactNode = null
  let body: ReactNode = null

  switch (block.type) {
    case 'figure': {
      if (!figures) {
        defaultTitle = FIGURE_META[block.figureId].question(noun)
        body = <p className="body-sm" style={muted}>No figures are stored for this report.</p>
      } else {
        const view = figureView(block.figureId, { figures, period, hasDemand })
        defaultTitle = view.title
        lede = view.lede
        aside = view.aside
        body = view.body
      }
      title = block.title || defaultTitle
      break
    }
    case 'chart': {
      defaultTitle = defaultChartTitle(block.chart)
      const chartTitle = block.title || defaultTitle
      title = chartTitle
      const result = chart?.state?.result ?? figures?.charts?.[block.id] ?? null
      lede = result && !!result.inPeriod === (block.chart.split === 'week') ? chartSummary(block.chart, result) : null
      if (!canEdit && (!result || isChartEmpty(result))) return null
      body = <ChartBlockBody block={block} title={chartTitle} result={result} kit={chart} canEdit={canEdit} />
      break
    }
    case 'heading':
      if (canEdit) {
        body = <TextField aria-label="Heading" placeholder="Heading" maxLength={200} value={block.text} onChange={e => onUpdate({ text: e.target.value })} />
      } else {
        if (!block.text.trim()) return null
        title = block.text
      }
      break
    case 'text': {
      const isEmpty = isReportHtmlEmpty(block.html)
      if (!canEdit && isEmpty) return null
      title = block.title ?? null
      if (canEdit && block.title) lede = <span className="body-sm" style={muted}>Add context the figures can’t show: what blocked the team, what changes next week.</span>
      body = canEdit ? (
        <>
          <ReportEditor
            labelledBy={block.title ? titleId : undefined}
            ariaLabel="Text"
            hint="Images: PNG or JPG, up to 10 MB."
            placeholder={block.title ? 'Write your notes…' : 'Write here…'}
            minHeight={160}
            value={block.html}
            onChange={html => onUpdate({ html })}
            onImageUpload={uploadReportImage}
          />
        </>
      ) : <ReportHtml html={block.html} />
      break
    }
    case 'image':
      if (!canEdit && !block.src) return null
      body = <ImageBlockBody block={block} canEdit={canEdit} onUpdate={onUpdate} />
      break
    case 'page_break':
      if (!canEdit) return null
      body = (
        <div className="flex items-center gap-3" aria-hidden="true">
          <span style={{ flex: 1, borderTop: '1px dashed var(--line-strong)' }} />
          <span className="caption" style={{ color: 'var(--ink-muted)' }}>A new PDF page starts here</span>
          <span style={{ flex: 1, borderTop: '1px dashed var(--line-strong)' }} />
        </div>
      )
      break
  }

  const renamable = canEdit && (block.type === 'figure' || block.type === 'text' || block.type === 'chart')
  function saveTitle(next: string) {
    if (block.type === 'figure' || block.type === 'chart') onUpdate({ title: next && next !== defaultTitle ? next : undefined })
    else onUpdate({ title: next || undefined })
  }

  return (
    <div id={blockDomId(block.id)} style={{ scrollMarginTop: 'var(--space-4)' }}>
      <Card eyebrow={eyebrowText(`${index + 1} · ${eyebrowFor(block, noun)}`)} actions={actions}>
        <div className="flex flex-col gap-4">
          {(title || lede || aside || renamable) && (
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div className="flex min-w-0 flex-1 flex-col gap-2" style={{ minWidth: 'min(100%, 320px)' }}>
                {renamable ? (
                  <EditableTitle
                    id={titleId}
                    value={typeof title === 'string' ? title : ''}
                    label={label}
                    placeholder={defaultTitle || 'Title'}
                    hint={block.type === 'figure' ? 'Leave empty to use the standard question.' : block.type === 'chart' ? 'Leave empty to describe the chart’s settings.' : 'Leave empty for a block without a title.'}
                    onSave={saveTitle}
                  />
                ) : title && <h2 id={titleId} className="heading-md" style={{ margin: 0 }}>{title}</h2>}
                {lede && <p className="body-ui" style={{ margin: 0 }}>{lede}</p>}
              </div>
              {aside}
            </div>
          )}
          {body}
        </div>
      </Card>
    </div>
  )
}

function ChartBlockBody({ block, title, result, kit, canEdit }: {
  block: ChartBlock
  title: string
  result: ChartResult | null
  kit: ChartKit | undefined
  canEdit: boolean
}) {
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)
  const [updating, setUpdating] = useState(false)
  const linked = block.savedChartId ? kit?.library?.find(c => c.id === block.savedChartId) ?? null : null
  const changedFromLibrary = !!linked && !sameChart(linked.config, block.chart)

  async function updateLibrary() {
    if (!linked || !kit) return
    setUpdating(true)
    try {
      const res = await fetch(`/api/saved-charts/${linked.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config: block.chart }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { toast({ tone: 'danger', title: 'Saved chart not updated', message: data.error ?? 'Something went wrong. Try again.' }); return }
      kit.onSaved(data.chart)
      toast({ tone: 'success', title: 'Saved chart updated', message: 'Reports that already use it keep their own copy.' })
    } catch {
      toast({ tone: 'danger', title: 'Saved chart not updated', message: 'Network error. Try again.' })
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative" aria-busy={kit?.state?.loading || undefined}>
        {result ? <CustomChartView config={block.chart} result={result} title={title} /> : !kit?.state?.loading && (
          <p className="body-sm" style={muted}>{canEdit ? 'The chart couldn’t be calculated.' : 'No figures are stored for this chart.'}</p>
        )}
        {kit?.state?.loading && (
          <div className="flex items-center gap-2 pt-1"><Spinner size="sm" label="Updating the chart" showLabel /></div>
        )}
      </div>
      {kit?.state?.error && <Alert tone="warning">The chart couldn’t be updated. Change a setting to try again.</Alert>}
      {canEdit && kit && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" iconStart={kit.open ? 'check' : 'pencil'} aria-expanded={kit.open} onClick={() => kit.setOpen(!kit.open)}>
              {kit.open ? 'Done' : 'Edit chart'}
            </Button>
            {linked && !changedFromLibrary && <span className="caption" style={muted}>Saved as “{linked.name}”</span>}
            {linked && changedFromLibrary && (
              <Button variant="ghost" size="sm" iconStart="upload" loading={updating} onClick={() => { void updateLibrary() }}>
                Update “{linked.name}”
              </Button>
            )}
            {!linked && <Button variant="ghost" size="sm" iconStart="plus" onClick={() => setSaving(true)}>Save to library</Button>}
          </div>
          {kit.open && <ChartBuilder config={block.chart} onChange={kit.onConfig} />}
          {saving && (
            <SaveChartDialog defaultName={title} config={block.chart} onClose={() => setSaving(false)} onSaved={kit.onSaved} />
          )}
        </>
      )}
    </div>
  )
}

/** A block title with a pencil to rename it in place: Enter or leaving the field saves, Escape cancels. */
function EditableTitle({ id, value, label, placeholder, hint, onSave }: {
  id: string
  value: string
  label: string
  placeholder: string
  hint: string
  onSave: (next: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const cancelled = useRef(false)
  const renameButton = useRef<HTMLButtonElement>(null)
  const addButton = useRef<HTMLButtonElement | HTMLAnchorElement>(null)

  function open() { cancelled.current = false; setDraft(value); setEditing(true) }
  function close() {
    setEditing(false)
    setTimeout(() => (renameButton.current ?? addButton.current)?.focus(), 0)
  }
  function commit() {
    if (cancelled.current) { cancelled.current = false; return }
    const next = draft.trim()
    if (next !== value) onSave(next)
    close()
  }

  if (editing) {
    return (
      <div className="w-full max-w-xl">
        <TextField
          label="Block title"
          value={draft}
          placeholder={placeholder}
          hint={hint}
          maxLength={200}
          autoFocus
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') { cancelled.current = true; close() }
          }}
        />
      </div>
    )
  }
  if (!value) {
    return (
      <div>
        <Button ref={addButton} variant="ghost" size="sm" iconStart="plus" onClick={open}>Add a title</Button>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <h2 id={id} className="heading-md" style={{ margin: 0 }}>{value}</h2>
      <IconButton ref={renameButton} icon="pencil" size="sm" label={`Rename ${label}`} onClick={open} />
    </div>
  )
}

function ImageBlockBody({ block, canEdit, onUpdate }: {
  block: Extract<ReportBlock, { type: 'image' }>
  canEdit: boolean
  onUpdate: (patch: Partial<ReportBlock>) => void
}) {
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function pick(files: File[]) {
    const file = files[0]
    if (!file) return
    const problem = reportImageProblem(file)
    if (problem) { setError(problem); return }
    setError(null)
    setProgress(0)
    try {
      const result = await uploadReportImage(file, setProgress)
      onUpdate({ src: result.url, width: result.width, height: result.height })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The image could not be uploaded.')
    } finally {
      setProgress(null)
    }
  }

  if (!block.src) {
    return (
      <div className="flex flex-col gap-2">
        <FileDrop
          label="Image"
          hint="PNG or JPG, up to 10 MB."
          multiple={false}
          files={progress === null ? [] : [{ name: 'Uploading…', progress }]}
          onFiles={pick}
        />
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary-hosted, arbitrary size */}
      <img src={block.src} alt={block.alt} width={block.width} height={block.height} style={{ maxWidth: '100%', height: 'auto', borderRadius: 'var(--radius-md)' }} />
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[220px] flex-1">
            <TextField aria-label="Alt text" placeholder="Describe the image (alt text)" value={block.alt} onChange={e => onUpdate({ alt: e.target.value })} />
          </div>
          <Button variant="secondary" size="sm" onClick={() => onUpdate({ src: '', alt: '', width: 0, height: 0 })}>Replace</Button>
        </div>
      )}
    </div>
  )
}
