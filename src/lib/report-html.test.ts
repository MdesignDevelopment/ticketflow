import { describe, it, expect } from 'vitest'
import { sanitizeReportHtml, reportHtmlIssues, isReportHtmlEmpty } from './report-html'

const IMG = 'https://res.cloudinary.com/demo/image/upload/v1/ticketflow/reports/a.jpg'

describe('sanitizeReportHtml', () => {
  it('removes scripts and event handlers', () => {
    const out = sanitizeReportHtml('<p onclick="x()">Hi<script>alert(1)</script></p><img src="x" onerror="alert(1)">')
    expect(out).toBe('<p>Hi</p>')
  })

  it('removes javascript: links but keeps the text', () => {
    const out = sanitizeReportHtml('<p><a href="javascript:alert(1)">click</a></p>')
    expect(out).toBe('<p>click</p>')
    expect(out).not.toContain('javascript')
  })

  it('adds rel and target to safe links', () => {
    expect(sanitizeReportHtml('<p><a href="https://example.com">x</a></p>')).toBe(
      '<p><a href="https://example.com" rel="noopener noreferrer" target="_blank">x</a></p>',
    )
    expect(sanitizeReportHtml('<p><a href="mailto:a@b.be">m</a></p>')).toContain('href="mailto:a@b.be"')
  })

  it('drops images that are not on Cloudinary, and the figure that held them', () => {
    expect(sanitizeReportHtml('<p>a</p><img src="https://evil.example/x.png">')).toBe('<p>a</p>')
    expect(sanitizeReportHtml('<figure class="tf-figure"><img src="data:image/png;base64,AAAA"><figcaption>c</figcaption></figure>')).toBe('')
  })

  it('normalises figure attributes', () => {
    const out = sanitizeReportHtml(`<figure class="evil" style="x" data-align="diagonal" data-size="huge" onclick="x"><img src="${IMG}" alt="a"></figure>`)
    expect(out).toBe(`<figure class="tf-figure" data-align="center" data-size="m"><img src="${IMG}" alt="a" /></figure>`)
  })

  it('keeps numeric width/height only', () => {
    const out = sanitizeReportHtml(`<figure><img src="${IMG}" alt="" width="640" height="abc"></figure>`)
    expect(out).toContain('width="640"')
    expect(out).not.toContain('height')
  })

  it('round-trips allowed markup unchanged', () => {
    const html =
      '<p>Plain <strong>bold</strong> <em>it</em> <u>u</u> <s>s</s> <code>c</code><br />next</p>' +
      '<h3>Title</h3><ul><li>one</li><li>two</li></ul><ol><li>1</li></ol><blockquote>q</blockquote>' +
      `<figure class="tf-figure" data-align="left" data-size="l"><img src="${IMG}" alt="Chart" width="800" height="600" /><figcaption>Caption</figcaption></figure>` +
      '<p><a href="https://example.com" rel="noopener noreferrer" target="_blank">link</a></p>'
    expect(sanitizeReportHtml(html)).toBe(html)
  })
})

describe('reportHtmlIssues / isReportHtmlEmpty', () => {
  it('counts images without alt text', () => {
    const html = `<figure class="tf-figure"><img src="${IMG}" alt="" /></figure><figure class="tf-figure"><img src="${IMG}" alt="ok" /></figure>`
    expect(reportHtmlIssues(html)).toEqual({ missingAlt: 1 })
    expect(reportHtmlIssues('<p>x</p>')).toEqual({ missingAlt: 0 })
  })

  it('detects empty content', () => {
    expect(isReportHtmlEmpty('')).toBe(true)
    expect(isReportHtmlEmpty('<p><br /></p>')).toBe(true)
    expect(isReportHtmlEmpty('<p>a</p>')).toBe(false)
    expect(isReportHtmlEmpty(`<figure><img src="${IMG}" /></figure>`)).toBe(false)
  })
})
