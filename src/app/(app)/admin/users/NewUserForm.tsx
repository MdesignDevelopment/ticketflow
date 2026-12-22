'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Dialog, PasswordField, Select, TextField, useToast } from '@mdesign-solutions/ui'
import { ROLE_OPTIONS } from './roles'

const FORM_ID = 'new-user-form'

export default function NewUserForm() {
  const router = useRouter()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'ENGINEER',
    engineerPrefix: '',
  })

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function reset() {
    setForm({ name: '', email: '', password: '', role: 'ENGINEER', engineerPrefix: '' })
    setError(null)
  }

  function close() {
    setOpen(false)
    reset()
  }

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        const body: Record<string, unknown> = {
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
        }
        if (form.engineerPrefix) body.engineerPrefix = parseInt(form.engineerPrefix)

        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          setError(data.error ?? 'Failed to create user')
          return
        }
        const name = form.name
        setOpen(false)
        reset()
        router.refresh()
        toast({ tone: 'success', title: 'User created', message: `${name} can now sign in.` })
      } catch {
        setError('Network error')
      }
    })
  }

  return (
    <>
      <Button variant="primary" iconStart="plus" onClick={() => setOpen(true)}>
        New user
      </Button>

      <Dialog
        open={open}
        onClose={close}
        title="Create a user"
        footer={
          <>
            <Button type="button" onClick={close}>Cancel</Button>
            <Button type="submit" form={FORM_ID} variant="primary" loading={isPending}>
              {isPending ? 'Creating…' : 'Create user'}
            </Button>
          </>
        }
      >
        <form id={FORM_ID} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TextField
            label="Full name"
            value={form.name}
            onChange={e => set('name', e.target.value)}
            required
            placeholder="John Doe"
            autoComplete="off"
          />
          <TextField
            label="Email"
            type="email"
            value={form.email}
            onChange={e => set('email', e.target.value)}
            required
            placeholder="john@example.com"
            autoComplete="off"
          />
          <PasswordField
            label="Password"
            value={form.password}
            onChange={e => set('password', e.target.value)}
            required
            minLength={6}
            hint="At least 6 characters"
            autoComplete="new-password"
          />
          <Select
            label="Role"
            options={ROLE_OPTIONS}
            value={form.role}
            onChange={e => set('role', e.target.value)}
          />
          <TextField
            label="Engineer prefix"
            type="number"
            min="1"
            optional
            value={form.engineerPrefix}
            onChange={e => set('engineerPrefix', e.target.value)}
            placeholder="e.g. 12"
            hint="Unique per engineer"
          />

          {error && <Alert tone="danger">{error}</Alert>}
        </form>
      </Dialog>
    </>
  )
}
