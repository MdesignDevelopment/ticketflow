'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert,
  Button,
  Dialog,
  OverflowMenu,
  PasswordField,
  Select,
  TextField,
  useToast,
} from '@mdesign-solutions/ui'
import { ROLE_OPTIONS } from './roles'

type User = {
  id: string
  name: string
  email: string
  role: string
  engineerPrefix: number | null
  active: boolean
  canReviewEscalations: boolean
}

type Props = {
  userId: string
  userName: string
  isActive: boolean
  user: User
}

const formFrom = (user: User) => ({
  name: user.name,
  email: user.email,
  role: user.role,
  engineerPrefix: user.engineerPrefix != null ? String(user.engineerPrefix) : '',
  password: '',
})

export default function UserActions({ userId, userName, isActive, user }: Props) {
  const router = useRouter()
  const { toast } = useToast()
  const [editOpen, setEditOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [isToggling, setIsToggling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState(() => formFrom(user))

  const formId = `edit-user-${userId}`

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function openEdit() {
    setForm(formFrom(user))
    setError(null)
    setEditOpen(true)
  }

  async function handleToggle() {
    setIsToggling(true)
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !isActive }),
      })
      router.refresh()
      if (res.ok) {
        toast({ tone: 'success', title: isActive ? 'User deactivated' : 'User activated', message: userName })
      } else {
        const data = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: `Could not ${isActive ? 'deactivate' : 'activate'} ${userName}`, message: data.error })
      }
    } catch {
      toast({ tone: 'danger', title: 'Network error', message: 'The change was not saved. Try again.' })
    } finally {
      setIsToggling(false)
      setConfirmOpen(false)
    }
  }

  async function handleReviewFlag() {
    const next = !user.canReviewEscalations
    setIsToggling(true)
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ canReviewEscalations: next }),
      })
      router.refresh()
      if (res.ok) {
        toast({ tone: 'success', title: next ? 'L2 review allowed' : 'L2 review stopped', message: userName })
      } else {
        const data = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: `Could not ${next ? 'allow' : 'stop'} L2 review for ${userName}`, message: data.error })
      }
    } catch {
      toast({ tone: 'danger', title: 'Network error', message: 'The change was not saved. Try again.' })
    } finally {
      setIsToggling(false)
    }
  }

  async function handleEdit(e: React.SyntheticEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        const body: Record<string, unknown> = {
          name: form.name,
          email: form.email,
          role: form.role,
        }
        if (form.engineerPrefix) body.engineerPrefix = parseInt(form.engineerPrefix)
        if (form.password) body.password = form.password

        const res = await fetch(`/api/users/${userId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          setError(data.error ?? 'Failed to update user')
          return
        }
        setEditOpen(false)
        router.refresh()
        toast({ tone: 'success', title: 'Changes saved', message: form.name })
      } catch {
        setError('Network error')
      }
    })
  }

  return (
    <>
      <OverflowMenu
        label={`Actions for ${userName}`}
        placement="bottom-end"
        disabled={isToggling}
        items={[
          { id: 'edit', label: 'Edit user', icon: 'pencil', onSelect: openEdit },
          ...(user.role !== 'ENGINEER'
            ? []
            : [{
                id: 'review-l2',
                label: user.canReviewEscalations ? 'Stop L2 review' : 'Allow L2 review',
                icon: 'shield-check' as const,
                onSelect: handleReviewFlag,
              }]),
          isActive
            ? { id: 'deactivate', label: 'Deactivate', icon: 'circle-x', danger: true, onSelect: () => setConfirmOpen(true) }
            : { id: 'activate', label: 'Activate', icon: 'circle-check', onSelect: handleToggle },
        ]}
      />

      <Dialog
        open={confirmOpen}
        onClose={() => { if (!isToggling) setConfirmOpen(false) }}
        size="sm"
        title={`Deactivate ${userName}?`}
        description="The account is marked inactive. You can activate it again at any time."
        footer={
          <>
            <Button type="button" onClick={() => setConfirmOpen(false)} disabled={isToggling}>Cancel</Button>
            <Button type="button" variant="danger" loading={isToggling} onClick={handleToggle}>
              Deactivate user
            </Button>
          </>
        }
      />

      <Dialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit ${userName}`}
        footer={
          <>
            <Button type="button" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" form={formId} variant="primary" loading={isPending}>
              {isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={handleEdit} className="flex flex-col gap-4">
          <TextField
            label="Full name"
            value={form.name}
            onChange={e => set('name', e.target.value)}
            required
            autoComplete="off"
          />
          <TextField
            label="Email"
            type="email"
            value={form.email}
            onChange={e => set('email', e.target.value)}
            required
            autoComplete="off"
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
          />
          <PasswordField
            label="New password"
            optional
            value={form.password}
            onChange={e => set('password', e.target.value)}
            minLength={6}
            placeholder="Min 6 characters"
            hint="Leave blank to keep the current password"
            autoComplete="new-password"
          />
          {error && <Alert tone="danger">{error}</Alert>}
        </form>
      </Dialog>
    </>
  )
}
