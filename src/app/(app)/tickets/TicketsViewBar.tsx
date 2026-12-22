'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Tabs, tabPanelProps } from '@mdesign-solutions/ui'

const ID = 'tickets-view'

export type TicketsView = 'daily' | 'tickets' | 'history' | 'archive'

/**
 * The view bar above the tickets content: Daily operations (admins only, first) / Tickets / History / Archive
 * (URL-driven via ?view=) and an optional actions slot at the right end. The active view is rendered by the server
 * page as children. The Tickets tab restores the last list filter.
 */
export default function TicketsViewBar({
  active,
  isAdmin = false,
  actions,
  children,
}: {
  active: TicketsView
  /** Admins also get the Daily operations view, as the first tab. */
  isAdmin?: boolean
  /** Page actions shown at the right end of the tabs row. */
  actions?: ReactNode
  children: ReactNode
}) {
  const router = useRouter()

  const onChange = (id: string) => {
    if (id === 'daily' || id === 'history' || id === 'archive') {
      router.push(`/tickets?view=${id}`, { scroll: false })
      return
    }
    const saved = sessionStorage.getItem('ticketsLastFilter')
    router.push(saved ? '/tickets' + saved : '/tickets', { scroll: false })
  }

  const items = [
    ...(isAdmin ? [{ id: 'daily', label: 'Daily operations' }] : []),
    { id: 'tickets', label: 'Tickets' },
    { id: 'history', label: 'History' },
    { id: 'archive', label: 'Archive' },
  ]

  return (
    <>
      <div className="no-print grid grid-cols-1">
        <Tabs
          id={ID}
          label="Tickets view"
          value={active}
          items={items}
          onChange={onChange}
          className="col-start-1 row-start-1"
        />
        {actions && (
          <div className="col-start-1 row-start-1 justify-self-end self-start flex h-11 items-center pl-3">{actions}</div>
        )}
      </div>
      <div {...tabPanelProps(ID, active)} className="flex flex-col gap-6">
        {children}
      </div>
    </>
  )
}
