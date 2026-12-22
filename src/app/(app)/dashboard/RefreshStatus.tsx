'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { IconButton, Spinner } from '@mdesign-solutions/ui'
import { formatDayMonth, formatTime } from '@/lib/business-days'

function relative(generatedAt: string, now: number): string {
  const t = new Date(generatedAt)
  const mins = Math.floor((now - t.getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return mins === 1 ? '1 min ago' : `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return hours === 1 ? '1 h ago' : `${hours} h ago`
  return `on ${formatDayMonth(t)} at ${formatTime(t)}`
}

/**
 * Header description of the Today view: "{date} – last refresh {relative}" + a ghost refresh button.
 * Phrasing content only (it sits inside PageHeader's <p>).
 */
export default function RefreshStatus({ date, generatedAt }: { date: string; generatedAt: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [now, setNow] = useState(() => Date.now())

  // Tick every 30 s. The text is derived from the generatedAt prop, so a fresh render reads "just now"
  // (a stale `now` older than generatedAt yields a negative age, which is < 1 min).
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  return (
    <span className="inline-flex items-center gap-1">
      {/* No aria-live: the text changes every minute, which a screen reader would keep announcing. */}
      <span suppressHydrationWarning>
        {date} – last refresh {relative(generatedAt, now)}
      </span>
      {pending ? (
        <span className="inline-flex size-8 items-center justify-center">
          <Spinner size="sm" label="Refreshing" />
        </span>
      ) : (
        <IconButton
          icon="refresh-cw"
          size="sm"
          variant="ghost"
          label="Refresh data"
          onClick={() => startTransition(() => router.refresh())}
        />
      )}
    </span>
  )
}
