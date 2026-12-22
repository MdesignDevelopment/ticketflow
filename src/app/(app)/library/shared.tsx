'use client'

import { useState, type ReactNode } from 'react'
import { Button, Card, Dialog, EmptyState, OverflowMenu } from '@mdesign-solutions/ui'

/** Pieces shared by the Library's tabs. */

export const truncate = (text: string, max: number) => (text.length > max ? text.substring(0, max) + '…' : text)

/** Kebab menu with Edit and Delete for one row. */
export function RowMenu({
  name,
  onEdit,
  onDelete,
  editLabel = 'Edit',
  deleteLabel = 'Delete',
}: {
  name: string
  onEdit: () => void
  onDelete: () => void
  editLabel?: string
  deleteLabel?: string
}) {
  return (
    <OverflowMenu
      label={`Actions for ${name}`}
      placement="bottom-end"
      items={[
        { id: 'edit', label: editLabel, icon: 'pencil', onSelect: onEdit },
        { id: 'delete', label: deleteLabel, icon: 'trash-2', danger: true, onSelect: onDelete },
      ]}
    />
  )
}

/** A List row that holds an inline edit form instead of a ListItem. */
export function EditRow({ children }: { children: ReactNode }) {
  return (
    <li className="md-list__item">
      <div className="flex w-full flex-col gap-3 py-2">{children}</div>
    </li>
  )
}

/** Confirms a delete. `target` null = closed. `description` replaces the default warning. */
export function ConfirmDeleteDialog({
  target,
  title,
  confirmLabel,
  description,
  onClose,
  onConfirm,
}: {
  target: { id: string; name: string } | null
  title: string
  confirmLabel: string
  description?: string
  onClose: () => void
  onConfirm: (id: string) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog
      open={target !== null}
      title={title}
      size="sm"
      description={target ? (description ?? `“${target.name}” will be permanently deleted. This can’t be undone.`) : undefined}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button
            variant="danger"
            iconStart="trash-2"
            loading={busy}
            onClick={async () => {
              if (!target) return
              setBusy(true)
              try { await onConfirm(target.id) } finally { setBusy(false) }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  )
}

export function EmptyCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <EmptyState title={title} icon="inbox">{children}</EmptyState>
    </Card>
  )
}
