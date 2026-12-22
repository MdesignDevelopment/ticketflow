'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Tabs, tabPanelProps } from '@mdesign-solutions/ui'

const ID = 'dashboard-view'

/**
 * The view bar, directly above the content: the view Tabs (their underline is the bar's baseline) and,
 * on the same row at the right end, the page actions (Export, New ticket). The active view is rendered by
 * the server page and passed as children.
 */
export default function DashboardViewBar({
  active,
  actions,
  panelClassName = 'flex flex-col gap-6',
  children,
}: {
  active: 'today' | 'trends'
  /** Page actions shown at the right end of the tabs row. */
  actions?: ReactNode
  /** Layout of the tab panel that holds the view. */
  panelClassName?: string
  children: ReactNode
}) {
  const router = useRouter()

  return (
    <>
      {/* One grid cell: the Tabs span the full width (their underline runs under the whole row) and the
          actions sit on top of it at the right end, in a box exactly as tall as a DS tab (44px, `.md-tab`),
          so the buttons' centre is the tab text's centre. */}
      <div className="no-print grid grid-cols-1">
        <Tabs
          id={ID}
          label="Dashboard view"
          value={active}
          items={[{ id: 'today', label: 'Today' }, { id: 'trends', label: 'Trends' }]}
          onChange={id => router.push(id === 'trends' ? '/dashboard?view=trends' : '/dashboard', { scroll: false })}
          className="col-start-1 row-start-1"
        />
        {actions && (
          <div className="col-start-1 row-start-1 justify-self-end self-start flex h-11 items-center pl-3">{actions}</div>
        )}
      </div>
      <div {...tabPanelProps(ID, active)} className={panelClassName}>
        {children}
      </div>
    </>
  )
}
