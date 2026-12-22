/**
 * Sanitized report HTML (see report-html.ts) -> a small block tree the PDF components render. PURE.
 * Input must already have gone through `sanitizeReportHtml`; unknown tags are walked through, their text kept.
 */
import { parseDocument } from 'htmlparser2'
import { FIGURE_ALIGNS, FIGURE_SIZES, type FigureAlign, type FigureSize } from '@/lib/report-html'

export interface Run {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  code?: boolean
  href?: string
}

export type Block =
  | { type: 'heading'; runs: Run[] }
  | { type: 'paragraph'; runs: Run[] }
  | { type: 'list'; ordered: boolean; items: Block[][] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'figure'; src: string; alt: string; align: FigureAlign; size: FigureSize; width: number | null; height: number | null; caption: Run[] }

/** Share of the text width per figure size. */
export const FIGURE_WIDTH_FRACTION: Record<FigureSize, number> = { s: 0.33, m: 0.5, l: 0.75, full: 1 }

interface N { type: string; name?: string; data?: string; attribs?: Record<string, string>; children?: N[] }

type Marks = Omit<Run, 'text'>

const INLINE_MARKS: Record<string, (m: Marks, n: N) => Marks> = {
  strong: m => ({ ...m, bold: true }),
  em: m => ({ ...m, italic: true }),
  u: m => ({ ...m, underline: true }),
  s: m => ({ ...m, strike: true }),
  code: m => ({ ...m, code: true }),
  a: (m, n) => (n.attribs?.href ? { ...m, href: n.attribs.href } : m),
}
const BLOCK_TAGS = new Set(['p', 'h3', 'ul', 'ol', 'li', 'blockquote', 'figure', 'figcaption'])

const num = (v: string | undefined) => (v && /^\d{1,5}$/.test(v) ? Number(v) : null)

/** Collapses whitespace runs (HTML semantics) but keeps explicit line breaks. */
function squash(text: string): string {
  return text.replace(/[ \t\r\n\f]+/g, ' ')
}

function collectRuns(nodes: N[], marks: Marks, out: Run[]): void {
  for (const n of nodes) {
    if (n.type === 'text') {
      if (n.data) out.push({ ...marks, text: squash(n.data) })
    } else if (n.type === 'tag') {
      if (n.name === 'br') out.push({ ...marks, text: '\n' })
      else if (n.name && BLOCK_TAGS.has(n.name)) collectRuns(n.children ?? [], marks, out) // stray block inside inline content
      else if (n.name === 'img') continue
      else collectRuns(n.children ?? [], INLINE_MARKS[n.name ?? '']?.(marks, n) ?? marks, out)
    }
  }
}

/** Merges neighbours with identical marks, trims the edges of the line and drops empties. */
export function normaliseRuns(runs: Run[]): Run[] {
  const merged: Run[] = []
  for (const r of runs) {
    if (!r.text) continue
    const last = merged[merged.length - 1]
    if (last && sameMarks(last, r)) last.text += r.text
    else merged.push({ ...r })
  }
  // collapse spaces around line breaks and at the ends
  for (let i = 0; i < merged.length; i++) {
    merged[i].text = merged[i].text.replace(/ *\n */g, '\n').replace(/ {2,}/g, ' ')
    if (i > 0 && merged[i - 1].text.endsWith(' ') && merged[i].text.startsWith(' ')) merged[i].text = merged[i].text.slice(1)
  }
  while (merged.length && !merged[0].text.replace(/^[ \n]+/, '')) merged.shift()
  if (merged.length) merged[0].text = merged[0].text.replace(/^[ \n]+/, '')
  while (merged.length && !merged[merged.length - 1].text.replace(/[ \n]+$/, '')) merged.pop()
  if (merged.length) merged[merged.length - 1].text = merged[merged.length - 1].text.replace(/[ \n]+$/, '')
  return merged.filter(r => r.text)
}

const sameMarks = (a: Run, b: Run) =>
  !!a.bold === !!b.bold && !!a.italic === !!b.italic && !!a.underline === !!b.underline &&
  !!a.strike === !!b.strike && !!a.code === !!b.code && a.href === b.href

const hasText = (runs: Run[]) => runs.some(r => r.text.trim() !== '')

/** Block children of a container; loose inline content between blocks becomes paragraphs. */
function parseBlocks(nodes: N[]): Block[] {
  const blocks: Block[] = []
  let loose: N[] = []
  const flush = () => {
    if (!loose.length) return
    const runs: Run[] = []
    collectRuns(loose, {}, runs)
    const clean = normaliseRuns(runs)
    if (hasText(clean)) blocks.push({ type: 'paragraph', runs: clean })
    loose = []
  }
  for (const n of nodes) {
    if (n.type === 'tag' && n.name && BLOCK_TAGS.has(n.name) && n.name !== 'li' && n.name !== 'figcaption') {
      flush()
      const b = parseBlock(n)
      if (b) blocks.push(...b)
    } else if (n.type === 'tag' && n.name === 'li') {
      flush()
      blocks.push(...parseBlocks(n.children ?? []))
    } else loose.push(n)
  }
  flush()
  return blocks
}

function parseBlock(n: N): Block[] | null {
  const kids = n.children ?? []
  switch (n.name) {
    case 'h3':
    case 'p': {
      const runs: Run[] = []
      collectRuns(kids, {}, runs)
      const clean = normaliseRuns(runs)
      if (!hasText(clean)) return null
      return [{ type: n.name === 'h3' ? 'heading' : 'paragraph', runs: clean }]
    }
    case 'ul':
    case 'ol': {
      const items = kids.filter(k => k.type === 'tag' && k.name === 'li').map(li => parseBlocks(li.children ?? [])).filter(b => b.length)
      return items.length ? [{ type: 'list', ordered: n.name === 'ol', items }] : null
    }
    case 'blockquote': {
      const blocks = parseBlocks(kids)
      return blocks.length ? [{ type: 'quote', blocks }] : null
    }
    case 'figure': {
      const img = findTag(kids, 'img')
      if (!img?.attribs?.src) return null
      const cap = findTag(kids, 'figcaption')
      const capRuns: Run[] = []
      if (cap) collectRuns(cap.children ?? [], {}, capRuns)
      const align = (FIGURE_ALIGNS as readonly string[]).includes(n.attribs?.['data-align'] ?? '') ? (n.attribs!['data-align'] as FigureAlign) : 'center'
      const size = (FIGURE_SIZES as readonly string[]).includes(n.attribs?.['data-size'] ?? '') ? (n.attribs!['data-size'] as FigureSize) : 'm'
      return [{
        type: 'figure', src: img.attribs.src, alt: img.attribs.alt ?? '', align, size,
        width: num(img.attribs.width), height: num(img.attribs.height), caption: normaliseRuns(capRuns),
      }]
    }
    default:
      return null
  }
}

function findTag(nodes: N[], name: string): N | null {
  for (const n of nodes) {
    if (n.type === 'tag' && n.name === name) return n
    const inner = n.children ? findTag(n.children, name) : null
    if (inner) return inner
  }
  return null
}

/** Parses sanitized report HTML. An empty or whitespace-only input gives []. */
export function parseReportHtml(html: string): Block[] {
  if (!html || !html.trim()) return []
  const doc = parseDocument(html) as unknown as N
  return parseBlocks(doc.children ?? [])
}

/** Every image URL in the tree (for pre-fetching). */
export function collectImageSrcs(blocks: Block[]): string[] {
  const out: string[] = []
  const walk = (bs: Block[]) => {
    for (const b of bs) {
      if (b.type === 'figure') out.push(b.src)
      else if (b.type === 'quote') walk(b.blocks)
      else if (b.type === 'list') b.items.forEach(walk)
    }
  }
  walk(blocks)
  return [...new Set(out)]
}
