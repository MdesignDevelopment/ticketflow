'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card } from '@mdesign-solutions/ui'
import TicketCreateForm from '@/components/tickets/TicketCreateForm'
import TicketSavedDialog, { type SavedTicket } from '@/components/tickets/TicketSavedDialog'
import type { TicketFormOptions } from '@/lib/ticket-form'

/** The full-page "new ticket" form (bookmarks, new tab), with the same success dialog as the popup. */
export default function NewTicketPageForm({ options }: { options: TicketFormOptions }) {
  const router = useRouter()
  const [saved, setSaved] = useState<SavedTicket | null>(null)

  return (
    <div className="w-full max-w-4xl">
      <Card>
        <TicketCreateForm layout="page" options={options} onSaved={setSaved} onCancel={() => router.back()} />
      </Card>
      {saved && <TicketSavedDialog ticket={saved} onClose={() => router.push('/tickets')} />}
    </div>
  )
}
