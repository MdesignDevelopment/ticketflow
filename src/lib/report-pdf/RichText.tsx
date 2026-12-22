import React from 'react'
import { Image, Link, Text, View } from '@react-pdf/renderer'
import { C, FONT, pdfText } from './theme'
import { FIGURE_WIDTH_FRACTION, type Block, type Run } from './html-nodes'

/** What the pre-fetch found for an image URL. `null` / missing means it could not be loaded. */
export type LoadedImage = { data: Buffer; format: 'jpg' | 'png' }
export type ImageMap = Map<string, LoadedImage | null>

const fontFor = (r: Run) => (r.code ? FONT.mono : r.bold && r.italic ? FONT.boldItalic : r.bold ? FONT.bold : r.italic ? FONT.italic : FONT.regular)

function RunView({ run, base }: { run: Run; base?: { color?: string; fontSize?: number } }) {
  const deco = [run.underline || run.href ? 'underline' : '', run.strike ? 'line-through' : ''].filter(Boolean).join(' ')
  const style = {
    fontFamily: fontFor(run),
    ...(run.href ? { color: C.brandStrong } : {}),
    ...(run.code ? { backgroundColor: C.surface200, fontSize: (base?.fontSize ?? 10) - 1 } : {}),
    ...(deco ? { textDecoration: deco as 'underline' } : {}),
  }
  const text = <Text style={style}>{pdfText(run.text)}</Text>
  return run.href ? <Link src={run.href} style={{ color: C.brandStrong }}>{text}</Link> : text
}

export function Runs({ runs, style }: { runs: Run[]; style?: Record<string, unknown> }) {
  return (
    <Text style={{ fontFamily: FONT.regular, fontSize: 10, lineHeight: 1.45, color: C.ink, ...style }}>
      {runs.map((r, i) => <RunView key={i} run={r} base={{ fontSize: (style?.fontSize as number) ?? 10 }} />)}
    </Text>
  )
}

function Figure({ block, images, textWidth }: { block: Extract<Block, { type: 'figure' }>; images: ImageMap; textWidth: number }) {
  const img = images.get(block.src)
  const width = Math.round(textWidth * FIGURE_WIDTH_FRACTION[block.size])
  // react-pdf has no text wrap around floats: left / right images sit on their side with the text above and below.
  const alignItems = block.align === 'left' ? 'flex-start' : block.align === 'right' ? 'flex-end' : 'center'
  return (
    <View wrap={false} style={{ alignItems, marginVertical: 6 }}>
      {img ? (
        // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt prop
        <Image src={{ data: img.data, format: img.format }} style={{ width }} />
      ) : (
        <View style={{ width, minHeight: 70, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', borderRadius: 4, backgroundColor: C.surface100, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
          <Text style={{ fontFamily: FONT.regular, fontSize: 8.5, color: C.inkMuted, textAlign: 'center' }}>Image could not be loaded</Text>
          {block.alt ? <Text style={{ fontFamily: FONT.italic, fontSize: 7.5, color: C.inkMuted, textAlign: 'center', marginTop: 2 }}>{pdfText(block.alt)}</Text> : null}
        </View>
      )}
      {block.caption.length > 0 && (
        <View style={{ width, marginTop: 3 }}>
          <Runs runs={block.caption} style={{ fontSize: 8, color: C.inkMuted, textAlign: block.align === 'center' ? 'center' : block.align === 'right' ? 'right' : 'left' }} />
        </View>
      )}
    </View>
  )
}

export function Blocks({ blocks, images, textWidth, tight = false }: { blocks: Block[]; images: ImageMap; textWidth: number; tight?: boolean }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'heading':
            return <View key={i} minPresenceAhead={40}><Runs runs={b.runs.map(r => ({ ...r, bold: true }))} style={{ fontSize: 12, marginTop: 8, marginBottom: 4, lineHeight: 1.3 }} /></View>
          case 'paragraph':
            return <View key={i} style={{ marginBottom: tight ? 0 : 6 }}><Runs runs={b.runs} /></View>
          case 'list':
            return (
              <View key={i} style={{ marginBottom: tight ? 2 : 6 }}>
                {b.items.map((item, n) => (
                  <View key={n} style={{ flexDirection: 'row', marginBottom: 2 }}>
                    <Text style={{ width: 16, fontFamily: FONT.regular, fontSize: 10, lineHeight: 1.45, color: C.inkMuted }}>{b.ordered ? `${n + 1}.` : '•'}</Text>
                    <View style={{ flex: 1 }}><Blocks blocks={item} images={images} textWidth={textWidth - 16} tight /></View>
                  </View>
                ))}
              </View>
            )
          case 'quote':
            return (
              <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: C.tileTeal, paddingLeft: 10, marginBottom: 6, marginLeft: 2 }}>
                <Blocks blocks={b.blocks} images={images} textWidth={textWidth - 13} />
              </View>
            )
          case 'figure':
            return <Figure key={i} block={b} images={images} textWidth={textWidth} />
        }
      })}
    </>
  )
}
