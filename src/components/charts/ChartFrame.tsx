'use client'

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'

/**
 * The frame of the M.Design charts (figure, visually hidden or shown title, legend, plot, "Show data" table), rebuilt
 * with the package's own class names for chart types the package doesn't have yet (radar, radial). Keep it in step
 * with the DS ChartFrame; move these charts into the package when it gets them.
 */
export function ChartFrame({ title, description, hideTitle, legend, tableHead, tableRows, plotRef, children }: {
  title: ReactNode
  description?: ReactNode
  hideTitle?: boolean
  legend?: ReactNode
  tableHead: ReactNode[]
  tableRows: ReactNode[][]
  plotRef?: RefObject<HTMLDivElement | null>
  children: ReactNode
}) {
  const id = useId().replace(/:/g, '')
  const [open, setOpen] = useState(false)
  return (
    <figure className="md-chart" aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined} style={{ margin: 0 }}>
      <figcaption className={hideTitle ? 'md-chart__head md-visually-hidden' : 'md-chart__head'}>
        <span className="md-chart__title" id={`${id}-t`}>{title}</span>
        {description && <span className="md-chart__desc" id={`${id}-d`}>{description}</span>}
      </figcaption>
      <div className="md-chart__body">
        {legend}
        <div className="md-chart__plot" ref={plotRef}>{children}</div>
      </div>
      <button type="button" className="md-link md-chart__toggle" aria-expanded={open} aria-controls={`${id}-table`} onClick={() => setOpen(o => !o)}>
        {open ? 'Hide data' : 'Show data'}
      </button>
      <div id={`${id}-table`} className={open ? 'md-table-wrap md-chart__table' : 'md-visually-hidden'}>
        <table className="md-table md-table--compact">
          <caption className="md-visually-hidden">{title}</caption>
          <thead><tr>{tableHead.map((h, i) => <th key={i} scope="col" className={i > 0 ? 'is-end' : undefined}>{h}</th>)}</tr></thead>
          <tbody>
            {tableRows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (c === 0
                  ? <th key={c} scope="row" className="md-chart__rowhead">{cell}</th>
                  : <td key={c} className="is-end">{cell}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

/** The DS legend: a coloured key beside each label. */
export function ChartKeyList({ items }: { items: Array<{ label: ReactNode; color: string; line?: boolean }> }) {
  return (
    <ul className="md-chart__legend">
      {items.map((it, i) => (
        <li key={i}>
          <span className={it.line ? 'md-chart__key md-chart__key--line' : 'md-chart__key'} style={{ background: it.color }} aria-hidden="true" />
          <span className="md-chart__legend-label">{it.label}</span>
        </li>
      ))}
    </ul>
  )
}

/** Follows the width of the plot as it resizes. */
export function usePlotWidth(fallback: number): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width) || fallback))
    ro.observe(el)
    return () => ro.disconnect()
  }, [fallback])
  return [ref, width]
}
