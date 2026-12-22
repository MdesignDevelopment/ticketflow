'use client'

import { useState, type MouseEvent } from 'react'
import { Button, type ButtonProps } from '@mdesign-solutions/ui'
import NewTicketDialog from './NewTicketDialog'

/**
 * A Button that opens the "New ticket" popup. Ctrl/Cmd/Shift-click or middle-click opens the full
 * page (/tickets/new) in a new tab instead, like a link would.
 */
export default function NewTicketButton({ onClick, onAuxClick, children, ...props }: Omit<ButtonProps, 'href' | 'target' | 'type'>) {
  const [open, setOpen] = useState(false)

  function openInNewTab() {
    window.open('/tickets/new', '_blank', 'noopener')
  }

  return (
    <>
      <Button
        {...props}
        type="button"
        onClick={(e: MouseEvent<HTMLButtonElement>) => {
          onClick?.(e)
          if (e.defaultPrevented) return
          if (e.ctrlKey || e.metaKey || e.shiftKey) {
            openInNewTab()
            return
          }
          setOpen(true)
        }}
        onAuxClick={(e: MouseEvent<HTMLButtonElement>) => {
          onAuxClick?.(e)
          if (e.button === 1 && !e.defaultPrevented) {
            e.preventDefault()
            openInNewTab()
          }
        }}
      >
        {children}
      </Button>
      <NewTicketDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}
