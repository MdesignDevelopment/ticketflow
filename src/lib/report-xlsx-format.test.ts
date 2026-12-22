import { describe, it, expect } from 'vitest'
import {
  allTicketIds, buildTicketRows, compareFigure, formatChange, htmlToBlocks, htmlToText, reportXlsxFilename, ticketGroups,
  type TicketDetail,
} from './report-xlsx-format'
import type { ReportSnapshot } from './report-snapshot'

describe('htmlToText', () => {
  it('renders headings, paragraphs and inline formatting as text', () => {
    const b = htmlToBlocks('<h3>Summary</h3><p>A <strong>good</strong> week &amp; calm.</p>')
    expect(b).toEqual([{ kind: 'heading', text: 'Summary' }, { kind: 'text', text: 'A good week & calm.' }])
  })
  it('renders bullets and numbered items', () => {
    expect(htmlToText('<ul><li>One</li><li>Two</li></ul><ol><li>First</li><li>Second</li></ol>'))
      .toBe('• One\n\n• Two\n\n1. First\n\n2. Second')
  })
  it('prefixes quotes and keeps line breaks', () => {
    expect(htmlToText('<blockquote><p>Line a<br>line b</p></blockquote>')).toBe('> Line a\n> line b')
  })
  it('writes links as text (url) and leaves bare urls alone', () => {
    expect(htmlToText('<p>See <a href="https://x.be/a">the doc</a>.</p>')).toBe('See the doc (https://x.be/a).')
    expect(htmlToText('<p><a href="https://x.be">https://x.be</a></p>')).toBe('https://x.be')
  })
  it('writes images with alt and caption', () => {
    const html = '<figure class="tf-figure"><img src="https://res.cloudinary.com/a.png" alt="Chart"><figcaption>Backlog trend</figcaption></figure>'
    expect(htmlToText(html)).toBe('[Image: Chart — Backlog trend]')
    expect(htmlToText('<figure><img alt="Only alt"></figure>')).toBe('[Image: Only alt]')
    expect(htmlToText('<figure><img alt=""></figure>')).toBe('[Image]')
  })
  it('decodes numeric entities and returns nothing for empty html', () => {
    expect(htmlToText('<p>caf&#233; &#x41;</p>')).toBe('café A')
    expect(htmlToText('')).toBe('')
    expect(htmlToText('<p></p><p><br></p>')).toBe('')
  })
})

describe('change formatting', () => {
  it('formats counts with a percentage, completion in pp and days', () => {
    expect(formatChange(12, 10, 'count').text).toBe('+2 (+20%)')
    expect(formatChange(5, 10, 'count').text).toBe('−5 (−50%)')
    expect(formatChange(3, 0, 'count').text).toBe('+3')
    expect(formatChange(84.5, 80, 'percent').text).toBe('+4.5 pp')
    expect(formatChange(2.1, 3.4, 'days').text).toBe('−1.3 days')
    expect(formatChange(4, 4, 'count')).toEqual({ text: 'No change', sign: 0 })
  })
  it('tones the change by which direction is better', () => {
    expect(compareFigure(12, 10, 'count', 'up')?.tone).toBe('good')
    expect(compareFigure(8, 10, 'count', 'up')?.tone).toBe('bad')
    expect(compareFigure(2, 3, 'days', 'down')?.tone).toBe('good')
    expect(compareFigure(12, 10, 'count', 'neutral')?.tone).toBe('neutral')
    expect(compareFigure(10, 10, 'count', 'up')?.tone).toBe('neutral')
    expect(compareFigure(null, 10, 'count', 'up')).toBeNull()
    expect(compareFigure(10, null, 'count', 'up')).toBeNull()
  })
})

const c = (ids: string[]) => ({ count: ids.length, ids })
const snapshot = {
  current: {
    range: { from: 'a', to: 'b' }, received: c(['t2', 't1']), solved: c(['t1']), completionPct: 50,
    resolution: { avg: 1, count: 1, excluded: 1, outliers: 0, ids: ['t1'], excludedIds: ['t3'], outlierIds: [] },
  },
  previous: null,
  weeks: [],
  split: { cutoff: '', solved: c(['t1']), atL2: c([]), onHold: c(['t2', 'gone']), notStarted: c([]), inProgress: c([]) },
} as unknown as ReportSnapshot

const details = new Map<string, TicketDetail>([
  ['t1', { ticketNumber: 'TF-10', partner: 'Acme', topic: 'Billing', owner: 'Ann', status: 'DONE', received: '2026-12-07', solved: '2026-12-08' }],
  ['t2', { ticketNumber: 'TF-2', partner: 'Beta', topic: null, owner: 'Bob', status: 'ON_HOLD', received: '2026-12-09', solved: null }],
  ['t3', { ticketNumber: 'TF-3', partner: 'Gamma', topic: 'X', owner: 'Cy', status: 'DONE', received: '2026-06-01', solved: '2026-12-10' }],
])

describe('ticket rows', () => {
  const label = (s: string) => s.toLowerCase()
  it('lists each ticket once per figure, sorted by ticket number, with labels and blanks', () => {
    const rows = buildTicketRows(ticketGroups(snapshot), details, label)
    const received = rows.filter(r => r.figure === 'Received')
    expect(received.map(r => r.ticket)).toEqual(['TF-2', 'TF-10'])
    expect(received[0]).toEqual({
      figure: 'Received', ticket: 'TF-2', partner: 'Beta', topic: '', owner: 'Bob', status: 'on_hold', received: '2026-12-09', solved: null,
    })
    expect(rows.filter(r => r.figure === 'Completion split — On hold').map(r => r.ticket)).toEqual(['(not found)', 'TF-2'])
    expect(rows.filter(r => r.figure === 'Not in average — received before history')).toHaveLength(1)
  })
  it('omits previous-period groups when there is no comparison and collects distinct ids', () => {
    expect(ticketGroups(snapshot).some(g => g.figure.includes('previous'))).toBe(false)
    expect(allTicketIds(snapshot).sort()).toEqual(['gone', 't1', 't2', 't3'])
  })
})

describe('filename', () => {
  it('marks drafts', () => {
    expect(reportXlsxFilename('2026-12-07', '2026-12-11', false)).toBe('TicketFlow-report-2026-12-07_2026-12-11.xlsx')
    expect(reportXlsxFilename('2026-12-07', '2026-12-11', true)).toBe('TicketFlow-report-2026-12-07_2026-12-11-DRAFT.xlsx')
  })
})
