/**
 * M.Design styling for the Excel exports (exceljs, server only): the light-theme tokens of
 * node_modules/@mdesign-solutions/ui/dist/tokens.css, the DS fonts, and the table shape every export uses
 * (teal header, cream zebra rows, line borders, frozen header, filters).
 *
 * Fonts: a workbook can't embed fonts, so cells name Figtree (text) and JetBrains Mono (ticket numbers, codes).
 * Excel shows them where they are installed (both are free Google Fonts) and substitutes its default font elsewhere.
 */
import ExcelJS from 'exceljs'

export const XC = {
  surface000: 'FFFFFFFF', surface100: 'FFFBF8EF', surface200: 'FFF3EBCF', line: 'FFDCD3B8', ink: 'FF1F3F4A', inkMuted: 'FF556B71',
  brandStrong: 'FF2F5F70', tileTeal: 'FF3E778A', onTileTeal: 'FFFBF8EF', tealSubtle: 'FFE3EEF0',
  good: 'FF2F5F70', bad: 'FFA23F2A', badSubtle: 'FFF6E0DA', partly: 'FF7F5C00', partlySubtle: 'FFF8ECC4',
}
export const XFONT = 'Figtree'
export const XMONO = 'JetBrains Mono'

export const DATE_FMT = 'dd/mm/yyyy'
export const PCT_FMT = '0.0%'
export const DEC_FMT = '0.0'
export const INT_FMT = '0'

export type XCell = string | number | Date | null
export interface XCol {
  header: string
  width: number
  fmt?: string
  align?: 'left' | 'right' | 'center'
  /** Ticket numbers and codes: JetBrains Mono. */
  mono?: boolean
}

export const xborder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: XC.line } }, bottom: { style: 'thin', color: { argb: XC.line } },
  left: { style: 'thin', color: { argb: XC.line } }, right: { style: 'thin', color: { argb: XC.line } },
}
export const xfill = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
export const xfont = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: XFONT, size: 11, color: { argb: XC.ink }, ...o })

/** A Brussels yyyy-mm-dd as a real Excel date (UTC midnight, so the serial date is that day whatever the server zone). */
export const ymdDate = (ymd: string | null | undefined): Date | null => (ymd ? new Date(`${ymd}T00:00:00Z`) : null)

export function newSheet(wb: ExcelJS.Workbook, name: string, gridlines = true): ExcelJS.Worksheet {
  return wb.addWorksheet(name, { properties: { tabColor: { argb: XC.tileTeal } }, views: [{ showGridLines: gridlines }] })
}

/** Header row at `row`, then the data; zebra rows, borders, frozen header and auto filter on request. Returns the last row. */
export function addTable(ws: ExcelJS.Worksheet, row: number, cols: XCol[], data: XCell[][], opts: { freeze?: boolean; filter?: boolean } = {}): number {
  cols.forEach((c, i) => { if ((ws.getColumn(i + 1).width ?? 0) < c.width) ws.getColumn(i + 1).width = c.width })
  const head = ws.getRow(row)
  cols.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.value = c.header
    cell.font = xfont({ bold: true, color: { argb: XC.onTileTeal } })
    cell.fill = xfill(XC.tileTeal)
    cell.border = xborder
    cell.alignment = { vertical: 'middle', horizontal: c.align ?? 'left', wrapText: true }
  })
  head.height = 22
  data.forEach((values, r) => {
    const line = ws.getRow(row + 1 + r)
    values.forEach((v, i) => {
      const cell = line.getCell(i + 1)
      cell.value = v
      cell.font = cols[i].mono ? xfont({ name: XMONO, size: 10 }) : xfont()
      cell.border = xborder
      if (r % 2 === 1) cell.fill = xfill(XC.surface100)
      if (cols[i].fmt && v !== null && typeof v !== 'string') cell.numFmt = cols[i].fmt!
      cell.alignment = { vertical: 'top', horizontal: cols[i].align ?? (typeof v === 'number' || v instanceof Date ? 'right' : 'left'), wrapText: typeof v === 'string' }
    })
  })
  const last = row + data.length
  if (opts.freeze !== false) ws.views = [{ state: 'frozen', ySplit: row, showGridLines: true }]
  if (opts.filter !== false) ws.autoFilter = { from: { row, column: 1 }, to: { row: last, column: cols.length } }
  return last
}

/** A muted italic line (captions, empty states). */
export function note(ws: ExcelJS.Worksheet, row: number, text: string): void {
  const cell = ws.getCell(row, 1)
  cell.value = text
  cell.font = xfont({ italic: true, color: { argb: XC.inkMuted }, size: 10 })
}

/**
 * The head of a summary sheet: an eyebrow ("TICKETFLOW · L1 SUPPORT"), the title, then label/value rows on a
 * surface-200 label column. Returns the next free row.
 */
export function summaryHead(ws: ExcelJS.Worksheet, title: string, meta: [string, string][], valueSpan = 3): number {
  ws.getColumn(1).width = Math.max(ws.getColumn(1).width ?? 0, 26)
  const eyebrow = ws.getCell(1, 1)
  eyebrow.value = 'TICKETFLOW · L1 SUPPORT'
  eyebrow.font = xfont({ bold: true, size: 9, color: { argb: XC.brandStrong } })
  const t = ws.getCell(2, 1)
  t.value = title
  t.font = xfont({ bold: true, size: 18 })
  ws.getRow(2).height = 28
  meta.forEach(([k, v], i) => {
    const r = 4 + i
    const label = ws.getCell(r, 1)
    label.value = k
    label.font = xfont({ bold: true })
    label.fill = xfill(XC.surface200)
    label.border = xborder
    label.alignment = { vertical: 'top' }
    const val = ws.getCell(r, 2)
    val.value = v
    val.font = xfont()
    val.border = xborder
    val.alignment = { vertical: 'top', wrapText: true }
    if (valueSpan > 1) ws.mergeCells(r, 2, r, 1 + valueSpan)
  })
  return 4 + meta.length + 1
}
