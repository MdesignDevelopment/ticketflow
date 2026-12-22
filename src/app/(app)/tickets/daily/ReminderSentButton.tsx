'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button, useToast } from '@mdesign-solutions/ui'
import { clearPendingFocus, focusAfterRefresh } from './focusAfterRefresh'

/**
 * Records that a reminder was sent to the partner, then refreshes the tab: the row leaves its band, so focus is
 * handed to the first existing `focusTarget` (next row link → band heading → queue heading), never to the page top.
 */
export default function ReminderSentButton({ ticketId, ticketNumber, reminderAfterDays, focusTarget }: {
  ticketId: string; ticketNumber: string; reminderAfterDays: number; focusTarget: string[]
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)

  async function record() {
    if (busy) return
    setBusy(true)
    try {
      const res = await fetch(`/api/tickets/${ticketId}/reminder`, { method: 'POST' })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(
          res.status === 403 ? "You can't record reminders for this ticket."
            : res.status === 404 ? `Ticket ${ticketNumber} no longer exists. Refresh the page.`
              : body?.error ?? 'Try again in a moment.',
        )
      }
      toast({
        tone: 'success',
        title: `Reminder recorded. Next one in ${reminderAfterDays} business day${reminderAfterDays === 1 ? '' : 's'}.`,
      })
      focusAfterRefresh(focusTarget)
      router.refresh()
    } catch (e) {
      clearPendingFocus()
      toast({ tone: 'danger', title: 'Reminder not recorded', message: e instanceof Error ? e.message : 'Try again in a moment.' })
    } finally {
      setBusy(false)
    }
  }

  // aria-disabled (not disabled) while busy, so the button keeps focus and is still announced.
  return (
    <Button
      variant="secondary" size="sm" iconStart="check" onClick={record}
      aria-disabled={busy || undefined} aria-busy={busy || undefined}
      aria-label={`Reminder sent for ticket ${ticketNumber}`}
    >
      Reminder sent
    </Button>
  )
}
