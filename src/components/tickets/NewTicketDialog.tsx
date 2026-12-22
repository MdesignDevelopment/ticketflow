'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Dialog, Skeleton } from '@mdesign-solutions/ui'
import type { TicketFormOptions } from '@/lib/ticket-form'
import TicketCreateForm, { type TicketPrefill } from './TicketCreateForm'
import TicketSavedDialog, { type SavedTicket } from './TicketSavedDialog'

const FORM_ID = 'new-ticket-dialog-form'

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; options: TicketFormOptions }

/** "New ticket" popup: the required fields, a collapsed "More fields" section, then the success view. */
export default function NewTicketDialog({ open, onClose, initial, title }: { open: boolean; onClose: () => void; initial?: TicketPrefill; title?: string }) {
  // Mounted only while open, so every open starts with fresh options and an empty (or prefilled) form.
  return open ? <OpenDialog onClose={onClose} initial={initial} title={title} /> : null
}

function OpenDialog({ onClose, initial, title }: { onClose: () => void; initial?: TicketPrefill; title?: string }) {
  const router = useRouter()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState<SavedTicket | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/tickets/form-options')
      .then(res => (res.ok ? (res.json() as Promise<TicketFormOptions>) : Promise.reject(new Error(String(res.status)))))
      .then(options => { if (!cancelled) setLoad({ state: 'ready', options }) })
      .catch(() => { if (!cancelled) setLoad({ state: 'error' }) })
    return () => { cancelled = true }
  }, [attempt])

  const retry = useCallback(() => {
    setLoad({ state: 'loading' })
    setAttempt(n => n + 1)
  }, [])

  if (saved) {
    return (
      <TicketSavedDialog
        ticket={saved}
        onClose={() => {
          router.refresh()
          onClose()
        }}
      />
    )
  }

  return (
    <Dialog
      open
      size="lg"
      className="tf-dialog-scroll"
      onClose={submitting ? undefined : onClose}
      title={title ?? 'New ticket'}
      description="Required fields first; the rest has sensible defaults."
      footer={
        load.state === 'ready' ? (
          <>
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form={FORM_ID} variant="primary" iconStart="check" loading={submitting}>
              Save ticket
            </Button>
          </>
        ) : undefined
      }
    >
      {load.state === 'loading' && (
        <div className="flex flex-col gap-4" role="status" aria-label="Loading the form">
          <Skeleton variant="block" height={56} />
          <Skeleton variant="block" height={56} />
          <Skeleton variant="block" height={96} />
        </div>
      )}
      {load.state === 'error' && (
        <Alert
          tone="danger"
          title="The form could not be loaded"
          action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}
        >
          Check your connection and try again.
        </Alert>
      )}
      {load.state === 'ready' && (
        <TicketCreateForm
          layout="dialog"
          formId={FORM_ID}
          options={load.options}
          initial={initial}
          onSubmittingChange={setSubmitting}
          onSaved={setSaved}
          onCancel={onClose}
        />
      )}
    </Dialog>
  )
}
