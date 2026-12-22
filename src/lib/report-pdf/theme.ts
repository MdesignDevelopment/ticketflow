/**
 * PDF palette: the LIGHT theme values of the M.Design tokens (node_modules/@mdesign-solutions/ui/dist/tokens.css).
 *
 * Fonts: the design-system fonts, Figtree (text) and JetBrains Mono (figures, codes), embedded from static files
 * (see fonts.ts). Only their Latin subset is embedded, hence `pdfText`, which folds what it doesn't cover.
 */
import { registerPdfFonts } from './fonts'

registerPdfFonts()

export const C = {
  surface000: '#ffffff',
  surface100: '#fbf8ef',
  surface200: '#f3ebcf',
  line: '#dcd3b8',
  ink: '#1f3f4a',
  inkMuted: '#556b71',
  brandStrong: '#2f5f70',
  tileTeal: '#3e778a',
  tealSubtle: '#e3eef0',
  yes: '#2f5f70',
  yesSubtle: '#e3eef0',
  partly: '#7f5c00',
  partlySubtle: '#f8ecc4',
  no: '#a23f2a',
  noSubtle: '#f6e0da',
  chart: ['#00809d', '#b47f00', '#4d5fc2', '#c25a77', '#47781c'],
  saffron: '#efb104',
  onSaffron: '#1f3f4a',
  grout: '#c99a1e',
  lineStrong: '#6f8387',
} as const

export const FONT = {
  regular: 'Figtree',
  semibold: 'Figtree-SemiBold',
  bold: 'Figtree-Bold',
  italic: 'Figtree-Italic',
  boldItalic: 'Figtree-BoldItalic',
  mono: 'JetBrainsMono',
  monoBold: 'JetBrainsMono-Bold',
} as const

/** A4 portrait, points. */
export const PAGE = { width: 595.28, height: 841.89, margin: 40 } as const
export const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2

const REPLACEMENTS: Record<string, string> = {
  '−': '-', '‑': '-', '‐': '-', '‒': '-', '―': '—',
  '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≈': '~', ' ': ' ',
  ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '︎': '', '️': '',
  '⚠': '',
}
// Above Latin-1, what the embedded Figtree (Latin subset) also draws; anything else is folded or dropped.
const WIN_ANSI_EXTRA = new Set('€‚„…†‡ˆ‰‹Œ‘’“”•–—˜™›œ')

/** Keeps only characters the embedded fonts can draw: accents are folded, unknown characters dropped. */
export function pdfText(s: string): string {
  let out = ''
  for (const ch of s) {
    if (ch === '\n' || ch === '\t') { out += ch; continue }
    const code = ch.codePointAt(0)!
    if (REPLACEMENTS[ch] !== undefined) { out += REPLACEMENTS[ch]; continue }
    if (code < 32 || code === 127) continue
    if (code <= 0xff || WIN_ANSI_EXTRA.has(ch)) { out += ch; continue }
    const folded = ch.normalize('NFD').replace(/[̀-ͯ]/g, '')
    if (folded !== ch && [...folded].every(c => c.codePointAt(0)! <= 0x7f)) out += folded
  }
  return out
}
