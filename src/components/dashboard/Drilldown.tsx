'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Alert, Button, Drawer, EmptyState, Skeleton, SkeletonGroup, Table, type TableColumn } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import LinkButton from '@/components/ui/LinkButton'
import { TicketStatusPill } from '@/components/ui/TicketPills'
import { formatNumericDate } from '@/lib/business-days'
import type { DrilldownRow } from '@/lib/drilldown'

export interface DrilldownRequest { title: string; ids: string[]; subtitle?: string }
interface DrilldownApi { open: (req: DrilldownRequest) => void }

const DrilldownContext = createContext<DrilldownApi | null>(null)

/** `null` when no DrilldownProvider is mounted. */
export function useDrilldown(): DrilldownApi | null {
  return useContext(DrilldownContext)
}

const MAX_LINK_IDS = 300

const columns: Array<TableColumn<DrilldownRow>> = [
  { key: 'ticketNumber', header: 'Ticket', render: r => <AppLink href={`/tickets/${r.id}`}>{r.ticketNumber}</AppLink> },
  { key: 'partner', header: 'Partner' },
  { key: 'topic', header: 'Topic', render: r => r.topic ?? '—' },
  { key: 'owner', header: 'Owner', render: r => r.owner || '—' },
  { key: 'status', header: 'Status', render: r => <TicketStatusPill status={r.status} /> },
  { key: 'receivedAt', header: 'Received', render: r => formatNumericDate(new Date(r.receivedAt)) },
  { key: 'ageDays', header: 'Age (business days)', align: 'end', mono: true },
]

export function DrilldownProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<DrilldownRequest | null>(null)
  const [rows, setRows] = useState<DrilldownRow[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const trigger = useRef<HTMLElement | null>(null)

  const open = useCallback((r: DrilldownRequest) => {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setRows(null)
    setError(false)
    setAttempt(0)
    setReq(r)
  }, [])

  const close = useCallback(() => {
    setReq(null)
    const el = trigger.current
    trigger.current = null
    // After the drawer has unmounted and released its focus trap.
    if (el) setTimeout(() => el.isConnected && el.focus(), 0)
  }, [])

  useEffect(() => {
    if (!req) return
    const ctrl = new AbortController()
    fetch('/api/admin/drilldown', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: req.ids }),
      signal: ctrl.signal,
    })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { rows: DrilldownRow[] }) => setRows([...data.rows].sort((a, b) => b.ageDays - a.ageDays)))
      .catch(e => { if (e?.name !== 'AbortError') setError(true) })
    return () => ctrl.abort()
  }, [req, attempt])

  const api = useMemo(() => ({ open }), [open])
  const count = req?.ids.length ?? 0
  const title = req ? `${req.title} — ${count} ticket${count === 1 ? '' : 's'}` : ''
  const href = req && count >= 1 && count <= MAX_LINK_IDS ? `/tickets?ids=${req.ids.map(encodeURIComponent).join(',')}` : null

  return (
    <DrilldownContext.Provider value={api}>
      {children}
      {req && (
        <Drawer
          open
          side="end"
          size="lg"
          title={title}
          description={req.subtitle}
          onClose={close}
          onOpenChange={o => { if (!o) close() }}
          footer={href ? <LinkButton href={href} variant="secondary">Open in tickets</LinkButton> : undefined}
        >
          {error ? (
            <Alert
              tone="danger"
              title="Could not load the tickets"
              action={<Button variant="secondary" size="sm" onClick={() => { setError(false); setRows(null); setAttempt(a => a + 1) }}>Try again</Button>}
            >
              Something went wrong while loading these tickets.
            </Alert>
          ) : rows === null ? (
            <SkeletonGroup loading label="Loading tickets">
              <Skeleton variant="text" lines={6} />
            </SkeletonGroup>
          ) : (
            <Table
              columns={columns}
              rows={rows}
              density="compact"
              empty={<EmptyState title="No tickets" pattern={false} />}
            />
          )}
        </Drawer>
      )}
    </DrilldownContext.Provider>
  )
}
