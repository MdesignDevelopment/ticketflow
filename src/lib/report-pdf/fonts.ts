/**
 * Server-only: registers the design-system fonts with react-pdf, once per process.
 *
 * The DS package ships Figtree / JetBrains Mono as variable woff2, which react-pdf's fontkit subsetter can't read
 * ("Offset is outside the bounds of the DataView"). The same OFL fonts as static, per-weight woff files come from
 * @fontsource/figtree and @fontsource/jetbrains-mono. They are read from node_modules at render time; next.config's
 * outputFileTracingIncludes keeps them in the server bundle.
 *
 * Each weight/style is its own family name (Figtree-Bold…), so the PDF code picks a face with `fontFamily` alone,
 * as it did with the built-in Helvetica faces.
 */
import path from 'node:path'
import { Font } from '@react-pdf/renderer'

const file = (pkg: string, name: string) => path.join(process.cwd(), 'node_modules', '@fontsource', pkg, 'files', name)

let registered = false

export function registerPdfFonts(): void {
  if (registered) return
  registered = true
  const faces: [string, string, string][] = [
    ['Figtree', 'figtree', 'figtree-latin-400-normal.woff'],
    ['Figtree-SemiBold', 'figtree', 'figtree-latin-600-normal.woff'],
    ['Figtree-Bold', 'figtree', 'figtree-latin-700-normal.woff'],
    ['Figtree-Italic', 'figtree', 'figtree-latin-400-italic.woff'],
    ['Figtree-BoldItalic', 'figtree', 'figtree-latin-700-italic.woff'],
    ['JetBrainsMono', 'jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff'],
    ['JetBrainsMono-Bold', 'jetbrains-mono', 'jetbrains-mono-latin-700-normal.woff'],
  ]
  for (const [family, pkg, name] of faces) Font.register({ family, src: file(pkg, name) })
  // Never hyphenate: words wrap whole, like on screen.
  Font.registerHyphenationCallback(word => [word])
}
