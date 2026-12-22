'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Badge, Button, DatePicker, Dialog, IconButton, List, ListItem, RadioGroup, TextField, useToast } from '@mdesign-solutions/ui'
import { AWAY_KIND_OPTIONS, NOTE_MAX, formatYmd, type AwayKind } from '@/lib/availability'

export interface PeriodView {
  id: string
  kind: AwayKind
  start: string
  end: string
  note: string | null
}

const FORM_ID = 'availability-form'

/** A date picked in the browser as yyyy-mm-dd (the day the user sees). */
function localYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

/** The profile's Availability card body: current and upcoming away periods, add and remove. */
export default function AvailabilitySettings({ periods, today }: { periods: PeriodView[]; today: string }) {
  const router = useRouter()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)

  async function remove(p: PeriodView) {
    setRemoving(p.id)
    try {
      const res = await fetch(`/api/profile/availability/${p.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: data.error ?? 'Could not remove the period' })
        return
      }
      toast({ tone: 'success', title: 'Period removed' })
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'Network error' })
    } finally {
      setRemoving(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="body-sm m-0 min-w-0 flex-1" style={{ color: 'var(--ink-muted)' }}>
          {periods.length === 0
            ? "You're available for tickets. Set the days you're on leave or working on a project, and nobody can assign you tickets then."
            : 'Nobody can assign you tickets on these days. You can still take one yourself.'}
        </p>
        <Button iconStart="plus" onClick={() => setOpen(true)}>Add period</Button>
      </div>

      {periods.length > 0 && (
        <List label="Away periods">
          {periods.map(p => {
            const now = p.start <= today && today <= p.end
            const kind = AWAY_KIND_OPTIONS.find(o => o.value === p.kind)?.label ?? p.kind
            const range = p.start === p.end ? formatYmd(p.start) : `${formatYmd(p.start)} – ${formatYmd(p.end)}`
            return (
              <ListItem
                key={p.id}
                icon={p.kind === 'LEAVE' ? 'calendar' : 'layers'}
                title={`${kind} · ${range}`}
                description={p.note ?? undefined}
                meta={now ? <Badge variant="teal">Now</Badge> : undefined}
                actions={
                  <IconButton
                    icon="trash-2"
                    label={`Remove ${kind.toLowerCase()} ${range}`}
                    variant="ghost"
                    size="sm"
                    disabled={removing === p.id}
                    onClick={() => remove(p)}
                  />
                }
              />
            )
          })}
        </List>
      )}

      {open && <AddPeriodDialog onClose={() => setOpen(false)} onSaved={() => { setOpen(false); router.refresh() }} />}
    </div>
  )
}

function AddPeriodDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast()
  const [kind, setKind] = useState<AwayKind>('LEAVE')
  const [range, setRange] = useState<{ start: Date | null; end: Date | null }>({ start: null, end: null })
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const close = () => { if (!submitting) onClose() }

  async function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault()
    setError(null)
    if (!range.start || !range.end) {
      setError('Pick the first and the last day.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/profile/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, start: localYmd(range.start), end: localYmd(range.end), note }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Could not save the period')
        return
      }
      toast({ tone: 'success', title: 'Period added' })
      onSaved()
    } catch {
      setError('Network error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open
      onClose={close}
      title="Add an away period"
      description="Nobody can assign you tickets from the first to the last day, both included."
      footer={
        <>
          <Button type="button" onClick={close} disabled={submitting}>Cancel</Button>
          <Button type="submit" form={FORM_ID} variant="primary" loading={submitting}>Add period</Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <RadioGroup
          label="What are you doing?"
          orientation="horizontal"
          options={AWAY_KIND_OPTIONS}
          value={kind}
          onChange={v => setKind(v as AwayKind)}
        />
        <DatePicker
          mode="range"
          label="Days"
          locale="en-GB"
          required
          min={startOfToday()}
          value={range}
          onChange={setRange}
          disabled={submitting}
        />
        <TextField
          label="Note"
          optional
          value={note}
          maxLength={NOTE_MAX}
          onChange={e => setNote(e.target.value)}
          placeholder={kind === 'LEAVE' ? 'e.g. Christmas holidays' : 'e.g. Network migration'}
          disabled={submitting}
        />
      </form>
    </Dialog>
  )
}
