/** Pure chart geometry for the report PDF (scales, bar rectangles, line segments). */

export interface PlotBox { left: number; top: number; width: number; height: number }

/** A "nice" axis: max rounded up to 1/2/5 x 10^k, at most `maxTicks` intervals. */
export function niceScale(dataMax: number, maxTicks = 4): { max: number; step: number; ticks: number[] } {
  const m = Number.isFinite(dataMax) && dataMax > 0 ? dataMax : 1
  const rough = m / maxTicks
  const pow = 10 ** Math.floor(Math.log10(rough))
  const f = rough / pow
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow
  const max = Math.ceil(m / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = 0; v <= max + step / 1000; v += step) ticks.push(Math.round(v * 1e6) / 1e6)
  return { max, step, ticks }
}

export const yFor = (value: number, max: number, box: PlotBox) => box.top + box.height * (1 - value / max)

export interface Band { index: number; x0: number; x1: number; center: number }

/** `n` equal columns across the plot box. */
export function categoryBands(n: number, box: PlotBox): Band[] {
  const w = n > 0 ? box.width / n : 0
  return Array.from({ length: n }, (_, i) => ({ index: i, x0: box.left + i * w, x1: box.left + (i + 1) * w, center: box.left + (i + 0.5) * w }))
}

export interface Bar { x: number; y: number; width: number; height: number; value: number; series: number; category: number }

/** Grouped bars: `series[s][i]` is the value of series s in category i. */
export function groupedBars(series: number[][], box: PlotBox, max: number, maxBarWidth = 16): Bar[] {
  const n = series[0]?.length ?? 0
  const bands = categoryBands(n, box)
  const k = series.length
  const gap = 2
  const out: Bar[] = []
  if (!n || !k) return out
  const barW = Math.max(1, Math.min(maxBarWidth, (bands[0].x1 - bands[0].x0) * 0.78 / k - gap))
  const groupW = k * barW + (k - 1) * gap
  for (const b of bands) {
    series.forEach((values, s) => {
      const v = values[b.index] ?? 0
      const y = yFor(v, max, box)
      out.push({
        x: b.center - groupW / 2 + s * (barW + gap), y, width: barW, height: Math.max(0, box.top + box.height - y),
        value: v, series: s, category: b.index,
      })
    })
  }
  return out
}

export interface LinePoint { x: number; y: number; value: number; index: number }

/** Points of a line; a null value breaks the line, so each returned segment is a run of consecutive values. */
export function lineSegments(values: Array<number | null>, box: PlotBox, max: number): LinePoint[][] {
  const bands = categoryBands(values.length, box)
  const segments: LinePoint[][] = []
  let cur: LinePoint[] = []
  values.forEach((v, i) => {
    if (v === null) { if (cur.length) segments.push(cur); cur = []; return }
    cur.push({ x: bands[i].center, y: yFor(v, max, box), value: v, index: i })
  })
  if (cur.length) segments.push(cur)
  return segments
}
