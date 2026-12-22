'use client'

import { Button, Select } from '@mdesign-solutions/ui'

/** The quick periods of the report tabs (every tab but General); keys as in getQuickRange. */
export const REPORT_PERIODS = [
  { value: 'month', label: 'This month', words: 'this month' },
  { value: 'last3m', label: 'Last 3 months', words: 'in the last 3 months' },
  { value: 'last6m', label: 'Last 6 months', words: 'in the last 6 months' },
  { value: 'year', label: 'This year', words: 'this year' },
  { value: 'all', label: 'All time', words: 'in total' },
]
export const periodWords = (quick: string) => REPORT_PERIODS.find(p => p.value === quick)?.words ?? 'in this period'

/** Head of a report tab: eyebrow, title and one line; at the right the Period select and Export report (prints the page). */
export default function ReportHead({ title, line, quick, admin, onQuick, lead = false }: {
  title: string; line: string; quick: string; admin: boolean; onQuick: (key: string) => void
  /** The line is the page's headline (General): larger, in ink. */
  lead?: boolean
}) {
  return (
    <header className="tf-trends__head">
      <div className="tf-trends__title">
        <span className="eyebrow tf-eyebrow">{admin ? 'Internal dashboard · Admin only' : 'Internal dashboard'}</span>
        <h1 className="heading-lg">{title}</h1>
        {lead
          ? <p className="body" style={{ color: 'var(--ink)', maxWidth: '44rem' }}>{line}</p>
          : <p className="body-ui">{line}</p>}
      </div>
      <div className="tf-trends__controls no-print">
        <div className="tf-trends__period">
          <Select label="Period" options={REPORT_PERIODS.map(({ value, label }) => ({ value, label }))} value={quick} onChange={e => onQuick(e.target.value)} />
        </div>
        <Button variant="secondary" iconStart="download" onClick={() => window.print()}>Export report</Button>
      </div>
    </header>
  )
}
