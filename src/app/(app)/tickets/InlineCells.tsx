'use client'

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar, AvatarGroup, Badge, Calendar, Combobox, Menu, Popover, Spinner, useToast } from '@mdesign-solutions/ui'
import { MultiSelect } from '@/components/ui/MultiSelect'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { CHOOSABLE_STATUS_OPTIONS, TicketStatusPill, URGENCY_OPTIONS, UrgencyPill } from '@/components/ui/TicketPills'
import StatusDialog from './StatusDialog'
import type { TicketRow } from './TicketsTable'

const DONE_DOC_STATUSES = ['ALREADY_EXISTS', 'NOT_NEEDED', 'WILL_CREATE', 'CREATED']

/* ---------------------------------------------------------------- hook */

interface InlineSaveArgs<T> {
  ticketId: string
  ticketNumber: string
  /** The value the server last sent for this field. */
  serverValue: T
  /** The PATCH body for a new value. */
  toBody: (v: T) => Record<string, unknown>
}

/**
 * Optimistic single-field save: updates locally, PATCHes the ticket, reverts and toasts on failure,
 * refreshes the server data on success. Inline edits stay quiet on success.
 */
export function useInlineSave<T>({ ticketId, ticketNumber, serverValue, toBody }: InlineSaveArgs<T>) {
  const router = useRouter()
  const { toast } = useToast()
  const [, startTransition] = useTransition()
  const [value, setValue] = useState<T>(serverValue)
  const [saving, setSaving] = useState(false)

  const valueRef = useRef(value)
  const savingRef = useRef(false)
  const toBodyRef = useRef(toBody)
  const mounted = useRef(true)
  useEffect(() => {
    valueRef.current = value
    toBodyRef.current = toBody
  })
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Follow the server after a refresh, unless a save is in flight.
  const serverKey = JSON.stringify(serverValue)
  const [seenServerKey, setSeenServerKey] = useState(serverKey)
  if (serverKey !== seenServerKey) {
    setSeenServerKey(serverKey)
    if (!saving) setValue(serverValue)
  }

  const save = useCallback(
    async (next: T, extraBody?: Record<string, unknown>) => {
      const prev = valueRef.current
      if (JSON.stringify(next) === JSON.stringify(prev)) return
      setValue(next)
      savingRef.current = true
      setSaving(true)
      try {
        const res = await fetch(`/api/tickets/${ticketId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...toBodyRef.current(next), ...extraBody }),
        })
        if (!res.ok) {
          const d = await res.json().catch(() => ({}))
          throw new Error(d?.error || 'Could not save the change. Try again.')
        }
        startTransition(() => router.refresh())
      } catch (err) {
        if (mounted.current) setValue(prev)
        toast({
          tone: 'danger',
          title: 'Not saved',
          message: err instanceof Error && err.message ? `#${ticketNumber}: ${err.message}` : `#${ticketNumber}: could not save the change.`,
        })
      } finally {
        savingRef.current = false
        if (mounted.current) setSaving(false)
      }
    },
    [ticketId, ticketNumber, router, toast],
  )

  return { value, save, saving }
}

/* ------------------------------------------------------------- helpers */

/** Resting display wrapped in the click-to-edit button; the spinner shows beside it while saving. */
function Cell({ saving, children }: { saving: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      {children}
      {saving && <Spinner size="sm" label="Saving" />}
    </div>
  )
}

/** A native button for Menu/Popover `trigger` (they add aria props and onClick). */
function editTrigger(field: string, ticketNumber: string, display: ReactNode) {
  return (
    <button type="button" className="tf-cell-edit">
      {display}
      <span className="sr-only">{`, change ${field} of #${ticketNumber}`}</span>
    </button>
  )
}

const MUTED = { color: 'var(--ink-muted)' }

/** Options plus the current value(s) when the list does not contain them. */
function withCurrent(options: string[], current: string[]): string[] {
  const missing = current.filter(c => c && !options.includes(c))
  return [...missing, ...options]
}

function toDate(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

function toYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const todayYmd = () =>new Date().toISOString().split('T')[0]

/* --------------------------------------------------------------- cells */

export function EngineerCell({ row, engineers }: { row: TicketRow; engineers: { id: string; name: string; away?: string | null }[] }) {
  const { value, save, saving } = useInlineSave<string>({
    ticketId: row.id,
    ticketNumber: row.ticketNumber,
    serverValue: row.engineerId,
    toBody: v => ({ engineerId: v }),
  })
  const [open, setOpen] = useState(false)
  const list = [...engineers]
  if (!list.some(e => e.id === row.engineerId)) list.unshift({ id: row.engineerId, name: row.engineerName })
  const name = list.find(e => e.id === value)?.name ?? row.engineerName
  const co = row.coEngineers.filter(c => c.name !== name)
  return (
    <Cell saving={saving}>
      <span className="inline-flex items-center gap-2">
        <Menu
          open={open}
          onOpenChange={setOpen}
          label={`Owner of #${row.ticketNumber}`}
          // Initials only; the Avatar carries the full name (aria-label + hover title).
          trigger={editTrigger('engineer', row.ticketNumber, <Avatar name={name} size="sm" />)}
          items={list.map(e => ({
            id: e.id,
            type: 'radio' as const,
            label: e.name,
            // Away today (leave, project): not assignable, unless already the owner.
            description: e.away ?? undefined,
            disabled: (!!e.away && e.id !== row.engineerId) || undefined,
            checked: e.id === value,
            onSelect: () => { setOpen(false); save(e.id) },
          }))}
        />
        {co.length > 0 && (
          <AvatarGroup people={co} size="sm" max={2} label={`Co-engineers: ${co.map(c => c.name).join(', ')}`} />
        )}
        {row.helpRequested && <Badge variant="accent">Help wanted</Badge>}
      </span>
    </Cell>
  )
}

export function PartnerCell({ row, partners }: { row: TicketRow; partners: string[] }) {
  const { value, save, saving } = useInlineSave<string>({
    ticketId: row.id,
    ticketNumber: row.ticketNumber,
    serverValue: row.designPartner,
    toBody: v => ({ designPartner: v }),
  })
  const [open, setOpen] = useState(false)
  return (
    <Cell saving={saving}>
      <Popover
        open={open}
        onOpenChange={setOpen}
        title="Change partner"
        width={280}
        trigger={editTrigger('partner', row.ticketNumber, value)}
      >
        <Combobox
          size="sm"
          data-autofocus
          aria-label={`Partner of #${row.ticketNumber}`}
          value={value}
          options={withCurrent(partners, [value])}
          onChange={v => {
            if (v === null) return // designPartner is required: ignore a clear
            setOpen(false)
            save(v)
          }}
        />
      </Popover>
    </Cell>
  )
}

/** Up to 2 zones in full; more than 2: the first one plus "+N" (all of them on hover). */
function PopZoneDisplay({ zones }: { zones: string[] }) {
  if (zones.length === 0) return <span style={MUTED}>—</span>
  if (zones.length <= 2) return <Badge>{zones.join(', ')}</Badge>
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" title={zones.join(', ')}>
      <Badge>{zones[0]}</Badge>
      <Badge>{`+${zones.length - 1}`}</Badge>
      <span className="sr-only">{`, ${zones.length} pop zones: ${zones.join(', ')}`}</span>
    </span>
  )
}

export function PopZoneCell({ row, popZones }: { row: TicketRow; popZones: string[] }) {
  const { value, save, saving } = useInlineSave<string>({
    ticketId: row.id,
    ticketNumber: row.ticketNumber,
    serverValue: row.popZone,
    toBody: v => ({ popZone: v }),
  })
  const split = (s: string) => s.split(', ').filter(Boolean)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string[]>([])

  function onOpenChange(next: boolean) {
    if (next) setDraft(split(value))
    else if (draft.join(', ') !== value) save(draft.join(', ')) // one save, on close, only if changed
    setOpen(next)
  }

  return (
    <Cell saving={saving}>
      <Popover
        open={open}
        onOpenChange={onOpenChange}
        title="Change pop zone"
        width={320}
        trigger={editTrigger('pop zone', row.ticketNumber, <PopZoneDisplay zones={split(value)} />)}
      >
        <MultiSelect
          size="sm"
          data-autofocus
          aria-label={`Pop zone of #${row.ticketNumber}`}
          value={draft}
          options={withCurrent(popZones, [...draft, ...split(value)])}
          onChange={setDraft}
        />
      </Popover>
    </Cell>
  )
}

export function StatusCell({ row, issueTopics }: { row: TicketRow; issueTopics: string[] }) {
  const { value, save, saving } = useInlineSave<string>({
    ticketId: row.id,
    ticketNumber: row.ticketNumber,
    serverValue: row.status,
    toBody: v => ({ status: v }),
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<{ open: boolean; status: string }>({ open: false, status: row.status })

  function choose(next: string) {
    setMenuOpen(false)
    if (next === value) return
    if (next === 'ON_HOLD') return setDialog({ open: true, status: next })
    if (next === 'DONE' || next === 'DONE_BY_L2') {
      if (row.issueTopic && DONE_DOC_STATUSES.includes(row.documentationStatus)) {
        save(next, row.actualEnd ? undefined : { actualEnd: todayYmd() })
      } else {
        setDialog({ open: true, status: next })
      }
      return
    }
    save(next)
  }

  // Reopened is offered only while the ticket can be reopened (or when it already is Reopened).
  const statusOptions = CHOOSABLE_STATUS_OPTIONS(row.status).filter(o => o.value !== 'REOPENED' || row.reopenUntil !== null || row.status === 'REOPENED')
  const reopenHint = row.reopenUntil ? `Can be reopened until ${formatWeekdayDayMonth(new Date(row.reopenUntil))}` : undefined

  return (
    <Cell saving={saving}>
      <Menu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        label={`Status of #${row.ticketNumber}`}
        trigger={editTrigger('status', row.ticketNumber, <TicketStatusPill status={value} />)}
        items={statusOptions.map(o => ({
          id: o.value,
          type: 'radio' as const,
          label: o.value === 'REOPENED' && reopenHint ? `${o.label} (${reopenHint.toLowerCase()})` : o.label,
          checked: o.value === value,
          onSelect: () => choose(o.value),
        }))}
      />
      <StatusDialog
        ticket={{
          id: row.id,
          ticketNumber: row.ticketNumber,
          status: row.status,
          issueTopic: row.issueTopic,
          actualEnd: row.actualEnd,
          documentationStatus: row.documentationStatus,
          description: row.description,
          onHoldReason: row.onHoldReason,
          escalationReason: row.escalationReason,
        }}
        reopenUntil={row.reopenUntil}
        issueTopics={issueTopics}
        open={dialog.open}
        initialStatus={dialog.status}
        onClose={() => setDialog(d => ({ ...d, open: false }))}
      />
    </Cell>
  )
}

const URGENCY_CHOICES = URGENCY_OPTIONS.filter(o => o.value !== 'NOT_SPECIFIED')

export function UrgencyCell({ row }: { row: TicketRow }) {
  const { value, save, saving } = useInlineSave<string>({
    ticketId: row.id,
    ticketNumber: row.ticketNumber,
    serverValue: row.urgency,
    toBody: v => ({ urgency: v }),
  })
  const [open, setOpen] = useState(false)
  return (
    <Cell saving={saving}>
      <Menu
        open={open}
        onOpenChange={setOpen}
        label={`Urgency of #${row.ticketNumber}`}
        trigger={editTrigger('urgency', row.ticketNumber, <UrgencyPill urgency={value} />)}
        items={URGENCY_CHOICES.map(o => ({
          id: o.value,
          type: 'radio' as const,
          label: o.label,
          checked: o.value === value,
          onSelect: () => { setOpen(false); save(o.value) },
        }))}
      />
    </Cell>
  )
}

export function StartDateCell({ row }: { row: TicketRow }) {
  const { value, save, saving } = useInlineSave<string>({
    ticketId: row.id,
    ticketNumber: row.ticketNumber,
    serverValue: row.startDateIso,
    toBody: v => ({ startDate: v }),
  })
  const [open, setOpen] = useState(false)
  const date = toDate(value)
  // Fixed '14 Dec 2026' format: toLocaleDateString can differ between Node and browser ICU
  // versions (e.g. 'Sep' vs 'Sept'), which would cause a hydration mismatch.
  const text = date
    ? `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
    : '—'
  return (
    <Cell saving={saving}>
      <Popover
        open={open}
        onOpenChange={setOpen}
        label={`Start date of #${row.ticketNumber}`}
        width="fit-content"
        trigger={editTrigger('start date', row.ticketNumber, <span className="whitespace-nowrap" style={MUTED}>{text}</span>)}
      >
        <Calendar
          locale="en-GB"
          autoFocus
          value={date}
          onChange={d => {
            if (!d) return
            setOpen(false)
            save(toYmd(d))
          }}
        />
      </Popover>
    </Cell>
  )
}
