'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Dialog, useToast } from '@mdesign-solutions/ui'

export default function ArchiveActions({ ticketId, ticketNumber, isAdmin }: { ticketId: string; ticketNumber?: string; isAdmin: boolean }) {
  const router = useRouter()
  const { toast } = useToast()
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [loading, setLoading] = useState<'restore' | 'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function restore() {
    setLoading('restore')
    const res = await fetch(`/api/tickets/${ticketId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archivedAt: null }),
    })
    if (res.ok) {
      toast({ tone: 'success', title: 'Ticket restored', message: ticketNumber ? `${ticketNumber} is back in the active list.` : undefined })
      router.refresh()
    } else {
      const d = await res.json().catch(() => ({}))
      setError(d.error ?? 'Failed to restore')
      toast({ tone: 'danger', title: 'Could not restore the ticket', message: d.error ?? 'Failed to restore' })
      setLoading(null)
    }
  }

  async function deletePermanently() {
    setLoading('delete')
    setError(null)
    const res = await fetch(`/api/tickets/${ticketId}`, { method: 'DELETE' })
    if (res.ok) {
      setShowDeleteModal(false)
      toast({ tone: 'success', title: 'Ticket deleted', message: ticketNumber ? `${ticketNumber} was permanently deleted.` : undefined })
      router.refresh()
    } else {
      const d = await res.json().catch(() => ({}))
      setError(d.error ?? 'Failed to delete')
      setLoading(null)
    }
  }

  const closeDialog = () => { if (!loading) setShowDeleteModal(false) }

  return (
    <>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" iconStart="undo-2" onClick={restore} loading={loading === 'restore'} disabled={loading !== null}>
          Restore
        </Button>
        {isAdmin && (
          <Button size="sm" variant="ghost" iconStart="trash-2" onClick={() => setShowDeleteModal(true)} disabled={loading !== null}>
            Delete
          </Button>
        )}
      </div>

      <Dialog
        open={showDeleteModal}
        onClose={closeDialog}
        size="sm"
        title="Permanently delete this ticket?"
        description={
          <>
            {ticketNumber && <span className="font-mono">{ticketNumber}</span>}
            {ticketNumber && ': '}
            This action cannot be undone. The ticket and all its data will be permanently removed from the system.
          </>
        }
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog} disabled={loading !== null}>Cancel</Button>
            <Button variant="danger" iconStart="trash-2" onClick={deletePermanently} loading={loading === 'delete'} disabled={loading !== null}>
              Delete permanently
            </Button>
          </>
        }
      >
        {error && <Alert tone="danger">{error}</Alert>}
      </Dialog>
    </>
  )
}
