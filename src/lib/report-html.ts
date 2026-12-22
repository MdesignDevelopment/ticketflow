import sanitizeHtml, { type IOptions, type Tag } from 'sanitize-html'

/**
 * The report write-up content model. Works on the server and in the browser (no DOM needed).
 *
 * Blocks: p, h3, ul/ol > li, blockquote, and images as
 *   figure.tf-figure[data-align][data-size] > img (+ optional figcaption).
 * Inline: strong, em, u, s, code, a[href], br.
 */

export const FIGURE_ALIGNS = ['left', 'center', 'right'] as const
export const FIGURE_SIZES = ['s', 'm', 'l', 'full'] as const
export type FigureAlign = (typeof FIGURE_ALIGNS)[number]
export type FigureSize = (typeof FIGURE_SIZES)[number]

export const IMAGE_HOST_PREFIX = 'https://res.cloudinary.com/'

const SAFE_LINK = /^(https?:|mailto:)/i

function isSafeLink(href: string | undefined): href is string {
  return !!href && SAFE_LINK.test(href.trim())
}

function numeric(v: string | undefined): string | undefined {
  return v && /^\d{1,5}$/.test(v.trim()) ? v.trim() : undefined
}

const OPTIONS: IOptions = {
  allowedTags: [
    'p', 'h3', 'ul', 'ol', 'li', 'blockquote', 'figure', 'figcaption', 'img',
    'strong', 'em', 'u', 's', 'code', 'a', 'br',
  ],
  allowedAttributes: {
    a: ['href', 'rel', 'target'],
    img: ['src', 'alt', 'width', 'height'],
    figure: ['class', 'data-align', 'data-size'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  // Whole subtrees that are never text.
  nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'template', 'iframe', 'object', 'embed', 'svg', 'math', 'head', 'title'],
  transformTags: {
    b: 'strong',
    i: 'em',
    strike: 's',
    del: 's',
    h1: 'h3',
    h2: 'h3',
    h4: 'h3',
    h5: 'h3',
    h6: 'h3',
    div: 'p',
    a: (tagName, attribs): Tag => {
      if (!isSafeLink(attribs.href)) return { tagName: 'span', attribs: {} } // not allowed: text is kept, the link is not
      return { tagName: 'a', attribs: { href: attribs.href.trim(), rel: 'noopener noreferrer', target: '_blank' } }
    },
    img: (tagName, attribs) => {
      const src = attribs.src?.trim()
      if (!src || !src.startsWith(IMAGE_HOST_PREFIX)) return { tagName: 'img', attribs: {} } // dropped by exclusiveFilter
      const out: Record<string, string> = { src, alt: attribs.alt ?? '' }
      const width = numeric(attribs.width)
      const height = numeric(attribs.height)
      if (width) out.width = width
      if (height) out.height = height
      return { tagName: 'img', attribs: out }
    },
    figure: (tagName, attribs) => ({
      tagName: 'figure',
      attribs: {
        class: 'tf-figure',
        'data-align': (FIGURE_ALIGNS as readonly string[]).includes(attribs['data-align']) ? attribs['data-align'] : 'center',
        'data-size': (FIGURE_SIZES as readonly string[]).includes(attribs['data-size']) ? attribs['data-size'] : 'm',
      },
    }),
  },
  exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src,
}

/** A figure with no image left (its image was dropped) is removed together with its caption. */
const FIGURE_WITHOUT_IMG = /<figure\b[^>]*>(?:(?!<img\b)[\s\S])*?<\/figure>/g

/** Reduces any HTML to the report content model. Safe to render with dangerouslySetInnerHTML. */
export function sanitizeReportHtml(html: string): string {
  if (!html) return ''
  return sanitizeHtml(html, OPTIONS).replace(FIGURE_WITHOUT_IMG, '')
}

/** True when there is no text and no image (empty paragraphs and line breaks do not count). */
export function isReportHtmlEmpty(html: string): boolean {
  if (!html) return true
  if (/<img\b/i.test(html)) return false
  const text = html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .trim()
  return text === ''
}

/** Things to fix before the report is used: images without alternative text. */
export function reportHtmlIssues(html: string): { missingAlt: number } {
  let missingAlt = 0
  for (const tag of sanitizeReportHtml(html).match(/<img\b[^>]*>/g) ?? []) {
    const alt = /\balt="([^"]*)"/.exec(tag)?.[1] ?? ''
    if (!alt.trim()) missingAlt += 1
  }
  return { missingAlt }
}
