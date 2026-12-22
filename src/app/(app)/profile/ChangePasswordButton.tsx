'use client'

import { useState } from 'react'
import { Button } from '@mdesign-solutions/ui'
import ChangePasswordDialog from '@/components/layout/ChangePasswordDialog'
import LockIcon from '@/components/ui/LockIcon'

export default function ChangePasswordButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button iconStart={<LockIcon />} onClick={() => setOpen(true)}>Change password</Button>
      <ChangePasswordDialog open={open} onOpenChange={setOpen} />
    </>
  )
}
