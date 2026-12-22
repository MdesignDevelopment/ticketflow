'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

/** Opening the ticket reads its assignment notifications: the bell and the "New" mark on Today clear. */
export default function MarkNotificationsRead({ ids }: { ids: string[] }) {
  const router = useRouter()
  const sent = useRef(false)
  useEffect(() => {
    if (sent.current || ids.length === 0) return
    sent.current = true
    fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    })
      .then(res => { if (res.ok) router.refresh() })
      .catch(() => { /* The bell still offers "Mark as read". */ })
  }, [ids, router])
  return null
}
