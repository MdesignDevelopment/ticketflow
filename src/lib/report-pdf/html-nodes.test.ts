import { describe, it, expect } from 'vitest'
import { sanitizeReportHtml } from '@/lib/report-html'
import { collectImageSrcs, parseReportHtml, FIGURE_WIDTH_FRACTION } from './html-nodes'

const IMG = 'https://res.cloudinary.com/demo/image/upload/sample.jpg'
const parse = (html: string) => parseReportHtml(sanitizeReportHtml(html))

describe('parseReportHtml', () => {
  it('maps headings and paragraphs with inline marks and links', () => {
    const blocks = parse('<h3>Summary</h3><p>A <strong>bold</strong>, <em>italic</em>, <u>under</u>, <s>gone</s>, <code>x=1</code> and <a href="https://example.com/a">a link</a>.</p>')
    expect(blocks[0]).toEqual({ type: 'heading', runs: [{ text: 'Summary' }] })
    const p = blocks[1]
    if (p.type !== 'paragraph') throw new Error('paragraph expected')
    expect(p.runs.find(r => r.text === 'bold')).toMatchObject({ bold: true })
    expect(p.runs.find(r => r.text === 'italic')).toMatchObject({ italic: true })
    expect(p.runs.find(r => r.text === 'under')).toMatchObject({ underline: true })
    expect(p.runs.find(r => r.text === 'gone')).toMatchObject({ strike: true })
    expect(p.runs.find(r => r.text === 'x=1')).toMatchObject({ code: true })
    expect(p.runs.find(r => r.text === 'a link')).toMatchObject({ href: 'https://example.com/a' })
    expect(p.runs.map(r => r.text).join('')).toBe('A bold, italic, under, gone, x=1 and a link.')
  })

  it('combines nested marks and keeps line breaks', () => {
    const [p] = parse('<p><strong><em>both</em></strong><br>next</p>')
    if (p.type !== 'paragraph') throw new Error('paragraph expected')
    expect(p.runs[0]).toMatchObject({ text: 'both', bold: true, italic: true })
    expect(p.runs.map(r => r.text).join('')).toBe('both\nnext')
  })

  it('maps lists, ordered and nested', () => {
    const [ul, ol] = parse('<ul><li>one</li><li>two<ul><li>inner</li></ul></li></ul><ol><li>first</li></ol>')
    expect(ul).toMatchObject({ type: 'list', ordered: false })
    if (ul.type !== 'list') throw new Error()
    expect(ul.items).toHaveLength(2)
    expect(ul.items[1][1]).toMatchObject({ type: 'list', ordered: false })
    expect(ol).toMatchObject({ type: 'list', ordered: true })
  })

  it('maps blockquotes, including loose text', () => {
    const [q] = parse('<blockquote><p>Said</p></blockquote>')
    expect(q).toEqual({ type: 'quote', blocks: [{ type: 'paragraph', runs: [{ text: 'Said' }] }] })
    const [q2] = parse('<blockquote>plain words</blockquote>')
    expect(q2).toMatchObject({ type: 'quote', blocks: [{ type: 'paragraph' }] })
  })

  it('maps figures with alignment, size, caption', () => {
    const html = `<figure class="tf-figure" data-align="left" data-size="m"><img src="${IMG}" alt="Sample" width="800" height="600"><figcaption>A <em>caption</em></figcaption></figure>`
    const [f] = parse(html)
    expect(f).toMatchObject({ type: 'figure', src: IMG, alt: 'Sample', align: 'left', size: 'm', width: 800, height: 600 })
    if (f.type !== 'figure') throw new Error()
    expect(f.caption.map(r => r.text).join('')).toBe('A caption')
    expect(FIGURE_WIDTH_FRACTION).toEqual({ s: 0.33, m: 0.5, l: 0.75, full: 1 })
  })

  it('defaults a figure to center / m and has no caption when absent', () => {
    const [f] = parse(`<figure><img src="${IMG}" alt=""></figure>`)
    expect(f).toMatchObject({ align: 'center', size: 'm', caption: [] })
  })

  it('drops empty paragraphs and returns [] for empty input', () => {
    expect(parse('<p></p><p><br></p>')).toEqual([])
    expect(parseReportHtml('')).toEqual([])
    expect(parseReportHtml('   ')).toEqual([])
  })

  it('collects each image once, including those inside lists and quotes', () => {
    const fig = (s: string) => `<figure><img src="${IMG}${s}" alt=""></figure>`
    const blocks = parse(`${fig('')}${fig('')}<blockquote>${fig('?a=1')}</blockquote>`)
    expect(collectImageSrcs(blocks)).toEqual([IMG, `${IMG}?a=1`])
  })

  it('never lets scripts through (sanitizer first)', () => {
    const blocks = parse('<p>ok<script>alert(1)</script></p>')
    expect(JSON.stringify(blocks)).not.toContain('alert')
  })
})
