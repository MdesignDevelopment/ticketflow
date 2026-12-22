/**
 * Pure helpers of the Excel report export (no prisma, no exceljs): HTML to plain text, change formatting and the
 * row building of the Tickets sheet. The workbook itself is assembled in report-xlsx.ts.
 */
import type { Counted } from '@/lib/report-figures'
import type { ReportSnapshot } from '@/lib/report-snapshot'

// ---------- HTML (report write-up content model) to plain text ----------

export interface TextBlock { kind: 'heading' | 'text'; text: string }

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€', laquo: '«', raquo: '»',
}

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m
  })
}

const attr = (attrs: string, name: string): string => {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs)
  return decodeEntities(m?.[1] ?? m?.[2] ?? '')
}

/**
 * Readable text of the sanitized write-up, one block per paragraph, heading, list item or quote:
 * headings as such, "• " bullets, "1. " numbered items, "> " quotes, links as "text (url)",
 * images as "[Image: alt — caption]".
 */
export function htmlToBlocks(html: string): TextBlock[] {
  const out: TextBlock[] = []
  let buf = ''
  let kind: TextBlock['kind'] = 'text'
  let prefix = ''
  let quote = 0
  const lists: { ordered: boolean; n: number }[] = []
  const links: { href: string; start: number }[] = []
  let figure: { alt: string; caption: string; inCaption: boolean } | null = null

  const flush = () => {
    const lines = buf.split('\n').map(l => l.trim()).filter(Boolean)
    buf = ''
    if (lines.length) {
      const q = quote > 0 ? '> ' : ''
      out.push({ kind, text: lines.map((l, i) => `${q}${i === 0 ? prefix : ''}${l}`).join('\n') })
    }
    kind = 'text'
    prefix = ''
  }
  const image = (alt: string, caption: string) => {
    out.push({ kind: 'text', text: `[Image: ${[alt, caption].filter(Boolean).join(' — ')}]`.replace('[Image: ]', '[Image]') })
  }

  const re = /<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|([^<]+|<)/gi
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m[4] !== undefined) {
      const text = decodeEntities(m[4]).replace(/\s+/g, ' ')
      if (figure?.inCaption) figure.caption += text
      else if (!figure) buf += text
      continue
    }
    const closing = m[1] === '/'
    const tag = m[2].toLowerCase()
    const attrs = m[3]
    switch (tag) {
      case 'p': case 'h3': case 'li': case 'ul': case 'ol': case 'blockquote': {
        flush()
        if (tag === 'blockquote') quote += closing ? -1 : 1
        else if (tag === 'ul' || tag === 'ol') {
          if (closing) lists.pop()
          else lists.push({ ordered: tag === 'ol', n: 0 })
        } else if (!closing) {
          if (tag === 'h3') kind = 'heading'
          if (tag === 'li') {
            const l = lists[lists.length - 1]
            prefix = l?.ordered ? `${++l.n}. ` : '• '
          }
        }
        if (quote < 0) quote = 0
        break
      }
      case 'br': buf += '\n'; break
      case 'a':
        if (closing) {
          const l = links.pop()
          if (l?.href && buf.slice(l.start).trim() !== l.href) buf += ` (${l.href})`
        } else links.push({ href: attr(attrs, 'href'), start: buf.length })
        break
      case 'figure':
        flush()
        if (closing) { if (figure) image(figure.alt.trim(), figure.caption.replace(/\s+/g, ' ').trim()); figure = null }
        else figure = { alt: '', caption: '', inCaption: false }
        break
      case 'figcaption': if (figure) figure.inCaption = !closing; break
      case 'img':
        if (figure) figure.alt = attr(attrs, 'alt')
        else { flush(); image(attr(attrs, 'alt').trim(), '') }
        break
      default: break // inline formatting (strong, em, u, s, code, span): text only
    }
  }
  flush()
  return out
}

/** The whole write-up as plain text, blocks separated by a blank line. */
export function htmlToText(html: string): string {
  return htmlToBlocks(html).map(b => b.text).join('\n\n')
}

// ---------- change formatting (same rules as src/components/dashboard/CompareTile.tsx) ----------

export type ChangeFormat = 'count' | 'percent' | 'days'
export type Better = 'up' | 'down' | 'neutral'
export type ChangeTone = 'good' | 'bad' | 'neutral'

const MINUS = '−'
const r1 = (n: number) => Math.round(n * 10) / 10
const sign = (n: number) => (n > 0 ? '+' : n < 0 ? MINUS : '')
const abs1 = (n: number) => String(Math.abs(r1(n)))

export function formatChange(cur: number, prev: number, format: ChangeFormat): { text: string; sign: -1 | 0 | 1 } {
  const diff = format === 'count' ? cur - prev : r1(cur - prev)
  if (diff === 0) return { text: 'No change', sign: 0 }
  const s = sign(diff)
  const dir = diff > 0 ? 1 : -1
  if (format === 'count') {
    const pct = prev > 0 ? ` (${sign(diff)}${Math.round((Math.abs(diff) / prev) * 100)}%)` : ''
    return { text: `${s}${Math.abs(diff)}${pct}`, sign: dir }
  }
  if (format === 'percent') return { text: `${s}${abs1(diff)} pp`, sign: dir }
  return { text: `${s}${abs1(diff)} days`, sign: dir }
}

/** Change text and its tone (better or worse); null when either period has no value. */
export function compareFigure(
  cur: number | null, prev: number | null, format: ChangeFormat, better: Better,
): { text: string; tone: ChangeTone } | null {
  if (cur === null || prev === null) return null
  const c = formatChange(cur, prev, format)
  const tone: ChangeTone = c.sign === 0 || better === 'neutral' ? 'neutral' : (c.sign > 0) === (better === 'up') ? 'good' : 'bad'
  return { text: c.text, tone }
}

// ---------- Tickets sheet rows ----------

/** Ticket facts the sheet needs; days are Brussels yyyy-mm-dd. */
export interface TicketDetail {
  ticketNumber: string
  partner: string
  topic: string | null
  owner: string
  status: string
  received: string | null
  solved: string | null
}

export interface TicketRow {
  figure: string
  ticket: string
  partner: string
  topic: string
  owner: string
  status: string
  received: string | null
  solved: string | null
}

/** The (figure label, ticket ids) groups of a report, in display order. */
export function ticketGroups(s: ReportSnapshot): { figure: string; counted: Pick<Counted, 'ids'> }[] {
  const groups: { figure: string; counted: Pick<Counted, 'ids'> }[] = [
    { figure: 'Received', counted: s.current.received },
    { figure: 'Solved', counted: s.current.solved },
    { figure: 'Average resolution time', counted: { ids: s.current.resolution.ids } },
    { figure: 'Not in average — received before history', counted: { ids: s.current.resolution.excludedIds } },
    { figure: 'Not in average — outlier', counted: { ids: s.current.resolution.outlierIds } },
    { figure: 'Completion split — Solved', counted: s.split.solved },
    { figure: 'Completion split — At L2', counted: s.split.atL2 },
    { figure: 'Completion split — On hold', counted: s.split.onHold },
    { figure: 'Completion split — Not started', counted: s.split.notStarted },
    { figure: 'Completion split — In progress', counted: s.split.inProgress },
  ]
  if (s.previous) {
    groups.push(
      { figure: 'Received (previous period)', counted: s.previous.received },
      { figure: 'Solved (previous period)', counted: s.previous.solved },
    )
  }
  return groups
}

export function allTicketIds(s: ReportSnapshot): string[] {
  return [...new Set(ticketGroups(s).flatMap(g => g.counted.ids))]
}

const byTicketNumber = (a: TicketRow, b: TicketRow) => a.ticket.localeCompare(b.ticket, 'en', { numeric: true })

/** One row per (figure, ticket). `details` is keyed by ticket id; a missing ticket shows as "(not found)". */
export function buildTicketRows(
  groups: { figure: string; counted: Pick<Counted, 'ids'> }[],
  details: ReadonlyMap<string, TicketDetail>,
  statusLabel: (status: string) => string,
): TicketRow[] {
  const rows: TicketRow[] = []
  for (const g of groups) {
    const part = g.counted.ids.map((id): TicketRow => {
      const d = details.get(id)
      if (!d) return { figure: g.figure, ticket: '(not found)', partner: '', topic: '', owner: '', status: '', received: null, solved: null }
      return {
        figure: g.figure, ticket: d.ticketNumber, partner: d.partner, topic: d.topic ?? '', owner: d.owner,
        status: statusLabel(d.status), received: d.received, solved: d.solved,
      }
    })
    rows.push(...part.sort(byTicketNumber))
  }
  return rows
}

export function reportXlsxFilename(fromDay: string, toDay: string, isDraft: boolean): string {
  return `TicketFlow-report-${fromDay}_${toDay}${isDraft ? '-DRAFT' : ''}.xlsx`
}
