'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Dialog, OverflowMenu, TextField, Textarea, useToast } from '@mdesign-solutions/ui'

type Solution = {
  id: string
  title: string
  description: string | null
  category: string | null
}

export default function SolutionActions({ solution }: { solution: Solution }) {
  const router = useRouter()
  const { toast } = useToast()
  const formId = useId()
  const [editOpen, setEditOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [isDeleting, setIsDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    title: solution.title,
    description: solution.description ?? '',
    category: solution.category ?? '',
  })

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        const res = await fetch(`/api/solutions/${solution.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          setError(data.error ?? 'Failed to update')
          return
        }
        setEditOpen(false)
        toast({ tone: 'success', title: 'Solution saved', message: form.title })
        router.refresh()
      } catch {
        setError('Network error')
      }
    })
  }

  async function handleDelete() {
    setIsDeleting(true)
    try {
      const res = await fetch(`/api/solutions/${solution.id}`, { method: 'DELETE' })
      setConfirmDelete(false)
      if (res.ok) toast({ tone: 'success', title: 'Solution deleted', message: solution.title })
      else toast({ tone: 'danger', title: 'Could not delete solution' })
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'Could not delete solution', message: 'Network error' })
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <>
      <OverflowMenu
        label={`Actions for ${solution.title}`}
        placement="bottom-end"
        items={[
          { id: 'edit', label: 'Edit', icon: 'pencil', onSelect: () => setEditOpen(true) },
          { id: 'delete', label: 'Delete', icon: 'trash-2', danger: true, onSelect: () => setConfirmDelete(true) },
        ]}
      />

      {/* Edit */}
      <Dialog
        open={editOpen}
        title="Edit solution"
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form={formId} loading={isPending}>
              {isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={handleEdit} className="flex flex-col gap-4">
          <TextField label="Title" value={form.title} onChange={e => set('title', e.target.value)} required />
          <TextField label="Category" optional value={form.category} onChange={e => set('category', e.target.value)} />
          <Textarea label="Description" optional rows={5} value={form.description} onChange={e => set('description', e.target.value)} />
          {error && <Alert tone="danger">{error}</Alert>}
        </form>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={confirmDelete}
        title="Delete this solution?"
        size="sm"
        description={`“${solution.title}” will be permanently deleted. This action cannot be undone.`}
        onClose={isDeleting ? undefined : () => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={isDeleting}>Cancel</Button>
            <Button variant="danger" iconStart="trash-2" onClick={handleDelete} loading={isDeleting}>
              {isDeleting ? 'Deleting…' : 'Delete solution'}
            </Button>
          </>
        }
      />
    </>
  )
}
