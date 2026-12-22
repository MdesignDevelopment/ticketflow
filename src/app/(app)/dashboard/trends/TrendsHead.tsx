'use client'

import { useState } from 'react'
import { Button } from '@mdesign-solutions/ui'
import type { TrendPeriod } from '@/lib/trend-periods'
import ExportDialog from '../ExportDialog'
import TrendsPeriodPicker from './TrendsPeriodPicker'

/** Trends page head: eyebrow, h1, the period line; at the right, bottom-aligned, the Period select and Export report. */
export default function TrendsHead({ period, periodLine, withView }: { period: TrendPeriod; periodLine: string; withView: boolean }) {
  const [exporting, setExporting] = useState(false)
  return (
    <header className="tf-trends__head">
      <div className="tf-trends__title">
        <span className="eyebrow tf-eyebrow">L1 Support</span>
        <h1 className="heading-lg">Trends</h1>
        <p className="body-ui">{periodLine}</p>
      </div>
      <div className="tf-trends__controls no-print">
        <div className="tf-trends__period"><TrendsPeriodPicker period={period} withView={withView} /></div>
        <Button variant="secondary" iconStart="download" onClick={() => setExporting(true)}>Export report</Button>
        <ExportDialog open={exporting} onClose={() => setExporting(false)} kind="trends" period={period} />
      </div>
    </header>
  )
}
