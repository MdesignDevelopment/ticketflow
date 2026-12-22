'use client'

import { Badge, Button, EmptyState, IconButton, List, ListItem, Popover, useToast } from '@mdesign-solutions/ui'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export interface BellItem {
  /** assigned: a stored notification (id = its row id). help / onHold: computed (id = its read key). */
  kind: 'assigned' | 'help' | 'onHold'
  id: string
  ticketId: string
  ticketNumber: string
  /** Second line; null for none. */
  text: string | null
  /** ISO: assigned at, help asked at, or on hold since. */
  since: string
}

const SECTIONS: Array<{ kind: BellItem['kind']; title: string; label: string }> = [
  { kind: 'assigned', title: 'Assigned to you', label: 'Tickets assigned to you' },
  { kind: 'help', title: 'Asking for help: join as a co-engineer', label: 'Tickets asking for help' },
  { kind: 'onHold', title: 'On hold for over 7 days', label: 'Tickets on hold' },
]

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
          ids: list.filter(i => i.kind === 'assigned').map(i => i.id),
          keys: list.filter(i => i.kind !== 'assigned').map(i => i.id),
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
    router.push(`/tickets/${item.ticketId}`)
  }

  const byKind = (kind: BellItem['kind']) => shown.filter(i => i.kind === kind)
  const label = SECTIONS
    .map(sec => ({ sec, n: byKind(sec.kind).length }))
    .filter(x => x.n > 0)
    .map(({ sec, n }) => sec.kind === 'assigned' ? `${s(n, 'ticket')} assigned to you`
      : sec.kind === 'help' ? `${s(n, 'ticket')} asking for help`
      : `${s(n, 'ticket')} on hold for over 7 days`)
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
              New assignments, help requests and tickets on hold for over 7 days show up here.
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
