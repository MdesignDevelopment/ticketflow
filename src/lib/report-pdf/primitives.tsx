/** Shared building blocks of the TicketFlow PDFs (report, trends): the PDF counterparts of the DS Card, Table, Stat. */
import React, { type ReactNode } from 'react'
import { Path, Polygon, Rect, StyleSheet, Svg, Text, View } from '@react-pdf/renderer'
import { TF_MARK } from '@/lib/brand-mark'
import type { TileModel, Tone } from './format'
import { C, FONT, PAGE, pdfText } from './theme'

export const CARD_PAD = 12

export const s = StyleSheet.create({
  page: { paddingTop: PAGE.margin, paddingBottom: 56, paddingHorizontal: PAGE.margin, backgroundColor: C.surface100, fontFamily: FONT.regular, fontSize: 10, color: C.ink },
  card: { backgroundColor: C.surface000, borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: CARD_PAD, marginBottom: 12 },
  h2: { fontFamily: FONT.bold, fontSize: 12.5, color: C.ink },
  desc: { fontFamily: FONT.regular, fontSize: 8.5, color: C.inkMuted, marginTop: 2 },
  muted: { fontFamily: FONT.regular, fontSize: 8.5, color: C.inkMuted },
  caption: { fontFamily: FONT.regular, fontSize: 7.5, color: C.inkMuted },
  eyebrow: { fontFamily: FONT.bold, fontSize: 7.5, color: C.brandStrong, letterSpacing: 1, textTransform: 'uppercase' },
})

/** The TicketFlow mark (public/brand/ticketflow-mark.svg, geometry TF_MARK), drawn with react-pdf primitives. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Rect width={96} height={96} rx={TF_MARK.radius} fill={C.tileTeal} />
      <Path d={TF_MARK.letters} fill={C.surface100} />
      <Rect {...TF_MARK.arm} fill={C.saffron} />
    </Svg>
  )
}

/** `keepTogether`: never split the card over two pages (for cards of a bounded height). */
export function Card({ title, description, children, keepTogether, style }: {
  title?: string; description?: string; children: ReactNode; keepTogether?: boolean; style?: Record<string, unknown>
}) {
  return (
    <View style={{ ...s.card, ...style }} wrap={keepTogether ? false : undefined}>
      {title ? (
        <View minPresenceAhead={90}>
          <Text style={s.h2}>{pdfText(title)}</Text>
          {description ? <Text style={s.desc}>{pdfText(description)}</Text> : null}
        </View>
      ) : null}
      <View style={{ marginTop: title ? 10 : 0 }}>{children}</View>
    </View>
  )
}

export interface Col { header: string; flex: number; align?: 'left' | 'right' }

/** A DS-style table: surface-200 header (repeated on each page), line rules, mono numbers when `mono` is set. */
export function Table({ cols, rows, rowStyle }: { cols: Col[]; rows: ReactNode[][]; rowStyle?: (i: number) => Record<string, unknown> | undefined }) {
  const cell = (c: Col, node: ReactNode, head: boolean, key: number) => (
    <View key={key} style={{ flex: c.flex, paddingRight: 4, justifyContent: 'center' }}>
      {typeof node === 'string' || typeof node === 'number' ? (
        <Text style={{ fontFamily: head ? FONT.bold : FONT.regular, fontSize: head ? 7.5 : 8.5, color: head ? C.inkMuted : C.ink, textAlign: c.align ?? 'left' }}>{pdfText(String(node))}</Text>
      ) : node}
    </View>
  )
  return (
    <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 4 }}>
      <View fixed wrap={false} style={{ flexDirection: 'row', backgroundColor: C.surface200, paddingVertical: 4, paddingHorizontal: 6 }}>
        {cols.map((c, i) => cell(c, c.header, true, i))}
      </View>
      {rows.map((r, ri) => (
        <View key={ri} wrap={false} style={{ flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 6, borderTopWidth: 1, borderTopColor: C.line, ...rowStyle?.(ri) }}>
          {cols.map((c, i) => cell(c, r[i], false, i))}
        </View>
      ))}
    </View>
  )
}

/** A number cell: JetBrains Mono, right-aligned (like the DS table's `is-mono` cells). */
export function Num({ children, color, bold }: { children: ReactNode; color?: string; bold?: boolean }) {
  return <Text style={{ fontFamily: bold ? FONT.monoBold : FONT.mono, fontSize: 8, color: color ?? C.ink, textAlign: 'right' }}>{children}</Text>
}

export const TONE: Record<Tone, { fg: string; bg: string }> = {
  success: { fg: C.yes, bg: C.yesSubtle },
  danger: { fg: C.no, bg: C.noSubtle },
  neutral: { fg: C.inkMuted, bg: C.surface200 },
}

export function Arrow({ direction, color }: { direction: 'up' | 'down' | 'flat'; color: string }) {
  return (
    <Svg width={8} height={8} viewBox="0 0 8 8">
      {direction === 'up' && <Polygon points="4,0.5 7.5,6.5 0.5,6.5" fill={color} />}
      {direction === 'down' && <Polygon points="0.5,1.5 7.5,1.5 4,7.5" fill={color} />}
      {direction === 'flat' && <Rect x={0.5} y={3} width={7} height={2} fill={color} />}
    </Svg>
  )
}

/**
 * A key figure, the PDF DS `Stat`: label, value + unit, an optional change pill and a source line.
 * `highlight` is the saffron Stat: at most one per document.
 */
export function Tile({ tile, note, highlight }: { tile: TileModel; note?: string; highlight?: boolean }) {
  const tone = tile.delta ? TONE[tile.delta.tone] : null
  const fg = highlight ? C.onSaffron : C.ink
  const muted = highlight ? C.onSaffron : C.inkMuted
  return (
    <View wrap={false} style={{ flex: 1, borderWidth: 1, borderColor: highlight ? C.saffron : C.line, borderRadius: 5, padding: 8, backgroundColor: highlight ? C.saffron : C.surface000 }}>
      <Text style={{ fontFamily: FONT.bold, fontSize: 7, color: muted, textTransform: 'uppercase', letterSpacing: 0.5 }}>{pdfText(tile.label)}</Text>
      <Text style={{ marginTop: 4 }}>
        <Text style={{ fontFamily: FONT.bold, fontSize: 20, color: fg }}>{tile.value}</Text>
        {tile.unit ? <Text style={{ fontFamily: FONT.regular, fontSize: 9, color: muted }}>{` ${tile.unit}`}</Text> : null}
      </Text>
      {tile.delta && tone ? (
        <View style={{ marginTop: 5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: highlight ? C.surface000 : tone.bg, borderRadius: 8, paddingVertical: 2, paddingHorizontal: 6 }}>
            <Arrow direction={tile.delta.direction} color={tone.fg} />
            <Text style={{ fontFamily: FONT.bold, fontSize: 8, color: tone.fg, marginLeft: 3 }}>{pdfText(tile.delta.text)}</Text>
          </View>
          {tile.delta.previous ? <Text style={{ ...s.caption, color: muted, marginTop: 3 }}>{pdfText(tile.delta.previous)}</Text> : null}
        </View>
      ) : null}
      {note ? <Text style={{ ...s.caption, color: muted, marginTop: 4 }}>{pdfText(note)}</Text> : null}
    </View>
  )
}

/** The running footer: "TicketFlow · <title>" and "Page n of m", on every page. */
export function PageFooter({ title }: { title: string }) {
  return (
    <View fixed style={{ position: 'absolute', left: PAGE.margin, right: PAGE.margin, bottom: 22, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6, flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ ...s.caption, flex: 1, paddingRight: 12 }}>{`TicketFlow · ${title}`}</Text>
      <Text style={s.caption} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  )
}
