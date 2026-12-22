import { Card, EmptyState } from '@mdesign-solutions/ui'
import type { ReactNode } from 'react'

/** A titled block of the dashboard: an h2, one line on what it answers, then its cards. */
export function Section({ title, description, children }: { title: ReactNode; description: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="heading-sm" style={{ color: 'var(--ink)', margin: 0 }}>{title}</h2>
        <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>{description}</p>
      </div>
      {children}
    </section>
  )
}

/** A Card around one chart: the Card shows the title (give the chart `hideTitle`), `sub` says how to read it. */
export function ChartCard({ title, sub, children, className }: { title: string; sub?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card title={title} className={['print-avoid-break', className].filter(Boolean).join(' ')}>
      <div className="flex flex-col gap-3">
        {sub && <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>{sub}</p>}
        {children}
      </div>
    </Card>
  )
}

/** Shown in place of a chart that has no data yet. */
export function NoChartData() {
  return (
    <EmptyState title="No tickets yet" icon="chart-column" pattern={false}>
      This chart fills in once tickets are logged.
    </EmptyState>
  )
}
