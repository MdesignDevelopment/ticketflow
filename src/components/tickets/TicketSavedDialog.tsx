'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Dialog, useToast } from '@mdesign-solutions/ui'
import LinkButton from '@/components/ui/LinkButton'
import { copyText, getEmailText } from './confirmationEmail'

export interface SavedTicket {
  id: string
  number: string
  engineerName: string
}

/** Success view after a ticket is saved: the confirmation email to copy, and a way to the ticket. */
export default function TicketSavedDialog({ ticket, onClose }: { ticket: SavedTicket; onClose: () => void }) {
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  async function handleCopy() {
    await copyText(getEmailText(ticket.number))
    setCopied(true)
    toast({ tone: 'success', title: 'Email copied', message: 'Paste it into your reply to the user.' })
    // Records the first reply time; the copy already succeeded, so a failure here is only logged.
    fetch(`/api/tickets/${ticket.id}/first-reply`, { method: 'POST' })
      .then(res => { if (!res.ok) console.error('first-reply not recorded', res.status) })
      .catch(err => console.error('first-reply not recorded', err))
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Dialog
      open
      size="lg"
      onClose={onClose}
      title={<>Ticket saved: <span className="font-mono">{ticket.number}</span></>}
      description="Copy the confirmation email below to send to the user."
      footer={
        <>
          <LinkButton href={`/tickets/${ticket.id}`} variant="secondary">
            Go to ticket
          </LinkButton>
          <Button variant="primary" iconStart={copied ? 'check' : 'copy'} onClick={handleCopy}>
            {copied ? 'Copied' : 'Copy email'}
          </Button>
        </>
      }
    >
      <div
        className="body-sm"
        style={{
          background: 'var(--surface-200)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-sm)',
          padding: 'var(--space-3)',
          color: 'var(--ink)',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          maxHeight: '280px',
          overflowY: 'auto',
        }}
      >
        {getEmailText(ticket.number)}
      </div>
    </Dialog>
  )
}
