import type { CellKind, L2Scale as L2ScaleModel, LegendItem, StripCell } from './situation'
import { dayText } from './situation'

/** "Wed 16" under a cell. */
const shortDay = (ymd: string) => dayText(ymd).split(' ').slice(0, 2).join(' ')

/** One row of business days: a cell per day (word inside, date under), quiet stretches folded into gaps. */
export function DayStrip({ cells, legend, label }: { cells: StripCell[]; legend: LegendItem[]; label: string }) {
  const meaning = new Map<CellKind, string>(legend.map(l => [l.kind, l.label]))
  return (
    <ol className="tf-strip" aria-label={label}>
      {cells.map(c =>
        c.type === 'gap' ? (
          <li key={`gap-${c.hidden}-${cells.indexOf(c)}`} className="tf-strip__day tf-strip__day--gap">
            <span className="tf-strip__cell" aria-hidden>…</span>
            <span className="tf-strip__date">
              <span aria-hidden>{`+${c.hidden}`}</span>
              <span className="sr-only">{`${c.hidden} more business days`}</span>
            </span>
          </li>
        ) : (
          <li
            key={c.ymd}
            className={`tf-strip__day${c.today ? ' tf-strip__day--today' : ''}`}
            aria-current={c.today ? 'date' : undefined}
          >
            <span className={`tf-strip__cell tf-kind--${c.kind}`}>
              {c.label}
              {meaning.has(c.kind) && <span className="sr-only">{`${c.label ? ', ' : ''}${meaning.get(c.kind)}`}</span>}
            </span>
            <span className="tf-strip__date">
              <span aria-hidden>{shortDay(c.ymd)}</span>
              <span className="sr-only">{dayText(c.ymd)}</span>
            </span>
          </li>
        ),
      )}
    </ol>
  )
}

/** The legend swatches, with the strip's one-line reading on the right. */
export function StripFooter({ legend, caption }: { legend: LegendItem[]; caption: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <ul className="tf-daylegend" aria-hidden>
        {legend.map(l => (
          <li key={l.kind}>
            <span className={`tf-daylegend__swatch tf-kind--${l.kind}`} />
            {l.label}
          </li>
        ))}
      </ul>
      <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>{caption}</p>
    </div>
  )
}

const pct = (v: number, max: number) => `${(Math.min(v, max) / max) * 100}%`

/** Business days at L2 on a 0 → max scale: recent, in between, old; a marker for today. */
export function L2Scale({ scale }: { scale: L2ScaleModel }) {
  const { ageDays, short, long, max } = scale
  const zones: Array<{ kind: CellKind; from: number; to: number }> = [
    { kind: 'teal', from: 0, to: short },
    { kind: 'empty', from: short, to: long },
    { kind: 'flag', from: long, to: max },
  ]
  // Hide a tick whose label would sit on the "Today" label.
  const near = (v: number) => Math.abs(v - ageDays) / max < 0.09
  const ticks = [0, long, max].filter(v => !near(v))
  return (
    <div>
      <p className="sr-only">
        {`${ageDays} business days at L2. Recent is under ${short}, old is over ${long}.`}
      </p>
      <div className="tf-scale" aria-hidden>
        <div className="tf-scale__track">
          {zones.map(z => (
            <span
              key={z.kind}
              className={`tf-scale__zone tf-kind--${z.kind}`}
              style={{ left: pct(z.from, max), width: `calc(${pct(z.to - z.from, max)} - 4px)` }}
            />
          ))}
          <span className="tf-scale__marker" style={{ left: pct(ageDays, max) }} />
        </div>
        <div className="tf-scale__ticks">
          {ticks.map(v => (
            <span key={v} className="tf-scale__tick" style={{ left: pct(v, max) }} data-edge={v === max ? 'end' : v === 0 ? 'start' : undefined}>
              {v}
            </span>
          ))}
          <span className="tf-scale__tick tf-scale__tick--today" style={{ left: pct(ageDays, max) }}>
            {`Today: ${ageDays}`}
          </span>
        </div>
      </div>
    </div>
  )
}
