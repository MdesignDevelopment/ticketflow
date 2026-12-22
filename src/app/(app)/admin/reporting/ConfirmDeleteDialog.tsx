'use client'

import { Button, Dialog } from '@mdesign-solutions/ui'

export default function ConfirmDeleteDialog({ open, title, children, busy, confirmLabel, onCancel, onConfirm }: {
  open: boolean
  title: string
  children: React.ReactNode
  busy: boolean
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={open}
      title={title}
      size="sm"
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <Button onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant="danger" iconStart="trash-2" onClick={onConfirm} loading={busy} disabled={busy}>{confirmLabel}</Button>
        </>
      }
    >
      {children}
    </Dialog>
  )
}
