'use client'

import { Badge, Button, EmptyState, IconButton, List, ListItem, Popover, useToast } from '@mdesign-solutions/ui'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export interface BellItem {
  /**
   * Stored notifications (id = its row id): assigned, review (an L2 request to decide), decided (an L2 decision, or a
   * contest for admins). Computed (id = its read key): help, onHold, overdue (an L2 request pending too long, admins).
   */
  kind: 'assigned' | 'help' | 'onHold' | 'review' | 'decided' | 'overdue'
  id: string
  ticketId: string
  ticketNumber: string
  /** Where the item opens; the ticket page when not set. */
  href?: string
  /** Everything this item stands for (merged L2 entries); when not set, just its own id or key. */
  marks?: { ids: string[]; keys: string[] }
  /** Second line; null for none. */
  text: string | null
  /** ISO: notified at, help asked at, on hold since, or L2 requested at. */
  since: string
}

const SECTIONS: Array<{ kind: BellItem['kind']; title: string; label: string; summary: (n: number) => string }> = [
  { kind: 'overdue', title: 'L2 requests waiting too long', label: 'Overdue L2 requests', summary: n => `${s(n, 'L2 request')} overdue` },
  { kind: 'review', title: 'L2 requests to review', label: 'L2 requests to review', summary: n => `${s(n, 'L2 request')} to review` },
  { kind: 'decided', title: 'L2 decisions', label: 'L2 decisions', summary: n => `${s(n, 'L2 decision')}` },
  { kind: 'assigned', title: 'Assigned to you', label: 'Tickets assigned to you', summary: n => `${s(n, 'ticket')} assigned to you` },
  { kind: 'help', title: 'Asking for help: join as a co-engineer', label: 'Tickets asking for help', summary: n => `${s(n, 'ticket')} asking for help` },
  { kind: 'onHold', title: 'On hold for over 7 days', label: 'Tickets on hold', summary: n => `${s(n, 'ticket')} on hold for over 7 days` },
]

/** Stored notifications are marked read by row id; the others by their computed key. */
const STORED: ReadonlyArray<BellItem['kind']> = ['assigned', 'review', 'decided']
const marksOf = (i: BellItem) => i.marks ?? (STORED.includes(i.kind) ? { ids: [i.id], keys: [] } : { ids: [], keys: [i.id] })

const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
const ago = (iso: string) => { const d = daysSince(iso); return d === 0 ? 'today' : d === 1 ? '1 day' : `${d} days` }
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * Header bell: unread assignments, help requests and long on-hold tickets, each with "Mark as read".
 * Always shown; with nothing unread it has no badge and opens to an empty state.
 */
export default function NotificationBellClient({ items }: { items: BellItem[] }) {
  const [open, setOpen] = useState(false)
  // Read here but not yet gone from the server's list (until the refresh lands).
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const router = useRouter()
  const { toast } = useToast()

  const shown = items.filter(i => !hidden.has(i.id))
  const count = shown.length

  async function markRead(list: BellItem[]) {
    setHidden(prev => new Set([...prev, ...list.map(i => i.id)]))
    try {
      const res = await fetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: list.flatMap(i => marksOf(i).ids),
          keys: list.flatMap(i => marksOf(i).keys),
        }),
      })
      if (!res.ok) throw new Error()
      router.refresh()
    } catch {
      setHidden(prev => { const next = new Set(prev); list.forEach(i => next.delete(i.id)); return next })
      toast({ tone: 'danger', title: 'Not marked as read', message: 'Try again.' })
    }
  }

  function openTicket(item: BellItem) {
    setOpen(false)
    void markRead([item])
    router.push(item.href ?? `/tickets/${item.ticketId}`)
  }

  const byKind = (kind: BellItem['kind']) => shown.filter(i => i.kind === kind)
  const label = SECTIONS
    .map(sec => ({ sec, n: byKind(sec.kind).length }))
    .filter(x => x.n > 0)
    .map(({ sec, n }) => sec.summary(n))
    .join(', ')
  const triggerLabel = count > 0 ? `${label}. Open notifications` : 'Notifications, none unread'

  return (
    <span className="relative inline-flex">
      <Popover
        open={open}
        onOpenChange={setOpen}
        placement="bottom-end"
        width={360}
        title="Notifications"
        trigger={<IconButton icon="bell" label={triggerLabel} variant="secondary" size="sm" />}
      >
        <div className="flex flex-col gap-3" style={{ maxHeight: 420, overflowY: 'auto' }}>
          {count === 0 ? (
            <EmptyState title="You're all caught up" icon="bell" titleAs="h3">
              New assignments, help requests, L2 requests and tickets on hold for over 7 days show up here.
            </EmptyState>
          ) : (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" iconStart="check" onClick={() => markRead(shown)}>Mark all as read</Button>
            </div>
          )}
          {SECTIONS.map(sec => {
            const list = byKind(sec.kind)
            if (list.length === 0) return null
            return (
              <section key={sec.kind} className="flex flex-col gap-1">
                <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>{sec.title}</p>
                <List density="compact" label={sec.label}>
                  {list.map(item => (
                    <ListItem
                      key={item.id}
                      title={<span className="font-mono">{item.ticketNumber}</span>}
                      description={item.text ?? undefined}
                      meta={item.kind === 'onHold' ? `${daysSince(item.since)} days` : ago(item.since)}
                      metaMono
                      onClick={() => openTicket(item)}
                      actions={
                        <IconButton icon="check" label={`Mark ${item.ticketNumber} as read`} variant="ghost" size="sm" onClick={() => markRead([item])} />
                      }
                    />
                  ))}
                </List>
              </section>
            )
          })}
        </div>
      </Popover>
      {/* Count: decorative, the button's label already says it. No badge when nothing is unread. */}
      {count > 0 && (
        <span className="absolute -top-2 -right-2 pointer-events-none" aria-hidden="true">
          <Badge variant="accent">{count}</Badge>
        </span>
      )}
    </span>
  )
}
