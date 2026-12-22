'use client'

import { useSyncExternalStore, type MouseEvent } from 'react'
import { Breadcrumbs, IconButton, useToast } from '@mdesign-solutions/ui'
import { useClientNav } from '@/components/ui/LinkButton'
import { copyText } from '@/components/tickets/confirmationEmail'

const STORAGE_KEY = 'ticketsLastFilter'
const noSubscribe = () => () => {}

/** "Tickets › #31901". The Tickets link restores the filter the list page saved, and navigates client-side. */
export function TicketBreadcrumbs({ ticketNumber }: { ticketNumber: string }) {
  // sessionStorage exists on the client only (null during the server render).
  const saved = useSyncExternalStore(noSubscribe, () => sessionStorage.getItem(STORAGE_KEY), () => null)
  const href = saved ? `/tickets${saved}` : '/tickets'
  const nav = useClientNav()
  return (
    <div
      onClick={(e: MouseEvent<HTMLDivElement>) => {
        const a = (e.target as HTMLElement).closest('a')
        if (a) nav(e as unknown as MouseEvent<HTMLAnchorElement>, a.getAttribute('href') ?? href)
      }}
    >
      <Breadcrumbs label="Breadcrumb" items={[{ label: 'Tickets', href }, { label: ticketNumber }]} />
    </div>
  )
}

/** A small copy button beside a value (POP zone codes). */
export function CopyValue({ value, label }: { value: string; label: string }) {
  const { toast } = useToast()
  return (
    <IconButton
      icon="copy"
      size="sm"
      label={label}
      onClick={async () => {
        await copyText(value)
        toast({ tone: 'success', title: 'Copied', message: value })
      }}
    />
  )
}
