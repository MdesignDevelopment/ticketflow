/**
 * The report builder's block model: what a report page is made of, in order. Pure and client-safe
 * (no `server-only` import), so both the editor UI and the server (API route, PDF) can share it.
 */
import { IMAGE_HOST_PREFIX, sanitizeReportHtml } from '@/lib/report-html'
import { sanitizeChartConfig, type ChartConfig } from '@/lib/custom-chart'

/** One of today's fixed figure sections (see ReportFigures.tsx); each usable at most once per report. */
export const FIGURE_BLOCKS = ['overview', 'demand', 'backlog', 'completionSplit'] as const
export type FigureBlockId = (typeof FIGURE_BLOCKS)[number]

export const NOTES_TITLE = 'Team lead notes'

export type ReportBlock =
  | { id: string; type: 'heading'; text: string }
  /** `title`: a titled text block (the standard report's "Team lead notes"); shown above the text. */
  | { id: string; type: 'text'; html: string; title?: string }
  | { id: string; type: 'image'; src: string; alt: string; width: number; height: number }
  | { id: string; type: 'page_break' }
  /** `title`: the author's own name for the section; the figure's standard question when absent. */
  | { id: string; type: 'figure'; figureId: FigureBlockId; title?: string }
  /** A custom chart. `savedChartId`: the library chart it was inserted from or saved as (its config is a copy). */
  | { id: string; type: 'chart'; chart: ChartConfig; title?: string; savedChartId?: string }

const MAX_BLOCKS = 40
const MAX_HEADING_LEN = 200
const MAX_ALT_LEN = 200
/** Total size of every text block's html combined, matching the old single-field bodyHtml cap. */
const MAX_TEXT_BYTES = 2_000_000

const newId = () => crypto.randomUUID()

/** The standard report: the four figures in the usual order, then a titled notes block. */
export function standardBlocks(bodyHtml?: string): ReportBlock[] {
  const blocks: ReportBlock[] = FIGURE_BLOCKS.map(figureId => ({ id: newId(), type: 'figure', figureId }))
  blocks.push({ id: newId(), type: 'text', title: NOTES_TITLE, html: bodyHtml?.trim() ?? '' })
  return blocks
}

/** Blocks of a report saved before blocks existed (`blocks` is null): the standard report with its old write-up. */
export const defaultBlocks = (bodyHtml?: string): ReportBlock[] => standardBlocks(bodyHtml)

/**
 * A report's blocks as stored (Report.blocks), ready to render: the standard report when there are none yet, and
 * without figure blocks that no longer exist (the removed Incidents and Activities figures).
 */
export function storedBlocks(blocks: unknown, bodyHtml?: string): ReportBlock[] {
  if (!Array.isArray(blocks)) return defaultBlocks(bodyHtml)
  return (blocks as ReportBlock[]).filter(b => b.type !== 'figure' || (FIGURE_BLOCKS as readonly string[]).includes(b.figureId))
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function sanitizeOne(v: unknown, seenFigures: Set<FigureBlockId>): ReportBlock | null {
  if (!isObj(v) || typeof v.type !== 'string') return null
  const id = typeof v.id === 'string' && v.id ? v.id : newId()
  switch (v.type) {
    case 'heading': {
      const text = typeof v.text === 'string' ? v.text.trim().slice(0, MAX_HEADING_LEN) : ''
      return { id, type: 'heading', text }
    }
    case 'text': {
      const html = typeof v.html === 'string' ? sanitizeReportHtml(v.html) : ''
      const title = typeof v.title === 'string' ? v.title.trim().slice(0, MAX_HEADING_LEN) : ''
      return title ? { id, type: 'text', html, title } : { id, type: 'text', html }
    }
    case 'image': {
      if (typeof v.src !== 'string' || !v.src.startsWith(IMAGE_HOST_PREFIX)) return null
      const width = typeof v.width === 'number' && v.width > 0 ? Math.round(v.width) : 0
      const height = typeof v.height === 'number' && v.height > 0 ? Math.round(v.height) : 0
      if (!width || !height) return null
      const alt = typeof v.alt === 'string' ? v.alt.trim().slice(0, MAX_ALT_LEN) : ''
      return { id, type: 'image', src: v.src, alt, width, height }
    }
    case 'page_break':
      return { id, type: 'page_break' }
    case 'figure': {
      if (!FIGURE_BLOCKS.includes(v.figureId as FigureBlockId)) return null
      const figureId = v.figureId as FigureBlockId
      if (seenFigures.has(figureId)) return null // singleton: a repeat is dropped, not duplicated
      seenFigures.add(figureId)
      const title = typeof v.title === 'string' ? v.title.trim().slice(0, MAX_HEADING_LEN) : ''
      return title ? { id, type: 'figure', figureId, title } : { id, type: 'figure', figureId }
    }
    case 'chart': {
      const chart = sanitizeChartConfig(v.chart)
      if (!chart) return null
      const title = typeof v.title === 'string' ? v.title.trim().slice(0, MAX_HEADING_LEN) : ''
      const savedChartId = typeof v.savedChartId === 'string' && v.savedChartId.length <= 40 ? v.savedChartId : ''
      return { id, type: 'chart', chart, ...(title ? { title } : {}), ...(savedChartId ? { savedChartId } : {}) }
    }
    default:
      return null
  }
}

/** The chart blocks of a report, as the figures need them. */
export const chartRequests = (blocks: ReportBlock[]) =>
  blocks.flatMap(b => (b.type === 'chart' ? [{ id: b.id, config: b.chart }] : []))

/** Validates and sanitizes a PATCH `blocks` payload. Returns null when the payload isn't usable at all. */
export function sanitizeBlocks(input: unknown): ReportBlock[] | null {
  if (!Array.isArray(input) || input.length > MAX_BLOCKS) return null
  const seenFigures = new Set<FigureBlockId>()
  const blocks: ReportBlock[] = []
  for (const raw of input) {
    const block = sanitizeOne(raw, seenFigures)
    if (block) blocks.push(block)
  }
  const encoder = new TextEncoder()
  const textBytes = blocks.reduce((n, b) => (b.type === 'text' ? n + encoder.encode(b.html).length : n), 0)
  if (textBytes > MAX_TEXT_BYTES) return null
  return blocks
}
