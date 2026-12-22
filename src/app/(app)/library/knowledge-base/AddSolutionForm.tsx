'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Dialog, TextField, Textarea, useToast } from '@mdesign-solutions/ui'

export default function AddSolutionForm() {
  const router = useRouter()
  const { toast } = useToast()
  const formId = useId()
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({ title: '', description: '', category: '' })

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function reset() {
    setForm({ title: '', description: '', category: '' })
    setError(null)
  }

  function close() {
    setOpen(false)
    reset()
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        const res = await fetch('/api/solutions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          setError(data.error ?? 'Failed to create solution')
          return
        }
        toast({ tone: 'success', title: 'Solution added', message: form.title })
        setOpen(false)
        reset()
        router.refresh()
      } catch {
        setError('Network error')
      }
    })
  }

  return (
    <>
      <Button variant="primary" iconStart="plus" onClick={() => setOpen(true)}>
        Add solution
      </Button>

      <Dialog
        open={open}
        title="Add a solution"
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="primary" type="submit" form={formId} loading={isPending}>
              {isPending ? 'Saving…' : 'Add solution'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField label="Title" value={form.title} onChange={e => set('title', e.target.value)} required placeholder="Solution title" />
          <TextField label="Category" optional value={form.category} onChange={e => set('category', e.target.value)} placeholder="e.g. Marlin, Comsof, Network" />
          <Textarea label="Description" optional rows={4} value={form.description} onChange={e => set('description', e.target.value)} placeholder="Describe the solution in detail…" />
          {error && <Alert tone="danger">{error}</Alert>}
        </form>
      </Dialog>
    </>
  )
}
