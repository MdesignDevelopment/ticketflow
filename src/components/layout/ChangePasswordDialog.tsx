'use client'

import { useState } from 'react'
import { Alert, Button, Dialog, PasswordField, useToast } from '@mdesign-solutions/ui'

const FORM_ID = 'change-password-form'

interface ChangePasswordDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export default function ChangePasswordDialog({ open, onOpenChange }: ChangePasswordDialogProps) {
  const { toast } = useToast()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function reset() {
    setCurrentPassword('')
    setNewPassword('')
    setConfirm('')
    setError(null)
    onOpenChange(false)
  }

  /** Cancel / Escape / backdrop: ignored while a save is in flight. */
  function close() {
    if (!submitting) reset()
  }

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault()
    setError(null)
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters')
      return
    }
    if (newPassword !== confirm) {
      setError('New password and confirmation do not match')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Failed to change password')
        return
      }
      reset()
      toast({ tone: 'success', title: 'Password changed' })
    } catch {
      setError('Network error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Change password"
      footer={
        <>
          <Button type="button" onClick={close} disabled={submitting}>Cancel</Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={submitting}>
            {submitting ? 'Saving…' : 'Change password'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <PasswordField
          label="Current password"
          value={currentPassword}
          onChange={e => setCurrentPassword(e.target.value)}
          required
          disabled={submitting}
          autoComplete="current-password"
        />
        <PasswordField
          label="New password"
          value={newPassword}
          onChange={e => setNewPassword(e.target.value)}
          required
          minLength={8}
          disabled={submitting}
          hint="At least 8 characters"
          autoComplete="new-password"
        />
        <PasswordField
          label="Confirm new password"
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
          required
          disabled={submitting}
          autoComplete="new-password"
        />
        {error && <Alert tone="danger">{error}</Alert>}
      </form>
    </Dialog>
  )
}
