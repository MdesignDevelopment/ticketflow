'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Tabs, tabPanelProps } from '@mdesign-solutions/ui'

export type ReportingTab = 'report' | 'shared' | 'archive' | 'scheduled' | 'charts'
const ID = 'reporting-tabs'

export default function ReportingTabs({ active, counts, children }: {
  active: ReportingTab
  /** Shown as a badge next to a tab's label; omitted tabs show no badge. */
  counts?: Partial<Record<ReportingTab, number>>
  children: ReactNode
}) {
  const router = useRouter()
  return (
    <>
      <Tabs
        id={ID}
        label="Reporting sections"
        value={active}
        items={[
          { id: 'report', label: 'My reports', count: counts?.report },
          { id: 'shared', label: 'Shared with me', count: counts?.shared },
          { id: 'archive', label: 'Old reports', count: counts?.archive },
          { id: 'charts', label: 'Saved charts', count: counts?.charts },
          { id: 'scheduled', label: 'Scheduled', count: counts?.scheduled },
        ]}
        onChange={id => router.push(id === 'report' ? '/admin/reporting' : `/admin/reporting?tab=${id}`, { scroll: false })}
      />
      <div {...tabPanelProps(ID, active)} className="flex flex-col gap-6">
        {children}
      </div>
    </>
  )
}
