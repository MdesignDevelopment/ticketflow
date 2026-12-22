'use client'

import { useState } from 'react'
import { Button } from '@mdesign-solutions/ui'
import ChangePasswordDialog from '@/components/layout/ChangePasswordDialog'

export default function ChangePasswordButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button iconStart="lock" onClick={() => setOpen(true)}>Change password</Button>
      <ChangePasswordDialog open={open} onOpenChange={setOpen} />
    </>
  )
}
