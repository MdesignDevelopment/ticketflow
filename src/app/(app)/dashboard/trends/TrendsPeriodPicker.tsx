'use client'

import { useRouter } from 'next/navigation'
import { Select } from '@mdesign-solutions/ui'
import { TREND_PERIODS, isTrendPeriod, type TrendPeriod } from '@/lib/trend-periods'

const OPTIONS = TREND_PERIODS.map(p => ({ value: p.id, label: p.label }))

/** The period picker: pushes ?period=… (and view=trends on the tabbed dashboard). */
export default function TrendsPeriodPicker({ period, withView }: { period: TrendPeriod; withView: boolean }) {
  const router = useRouter()
  return (
    <Select
      label="Period"
      options={OPTIONS}
      value={period}
      onChange={e => {
        const next = e.target.value
        if (!isTrendPeriod(next)) return
        router.push(withView ? `/dashboard?view=trends&period=${next}` : `/dashboard?period=${next}`, { scroll: false })
      }}
    />
  )
}
