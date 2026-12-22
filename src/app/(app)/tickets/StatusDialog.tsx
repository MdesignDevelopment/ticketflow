'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, DatePicker, Dialog, Select, Textarea, useToast } from '@mdesign-solutions/ui'
import { CHOOSABLE_STATUS_OPTIONS, TicketStatusPill } from '@/components/ui/TicketPills'
import { ESCALATION_REASON_OPTIONS, isEscalationReason } from '@/lib/escalation-reasons'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { ON_HOLD_REASON, ON_HOLD_REASON_OPTIONS, isOnHoldReason } from '@/lib/on-hold-reasons'

const DOC_OPTIONS = [
  { value: 'ALREADY_EXISTS', label: 'Already Exists' },
  { value: 'NOT_NEEDED',     label: 'Not Needed' },
  { value: 'WILL_CREATE',    label: 'Will Create' },
  { value: 'CREATED',        label: 'Created' },
]

interface Ticket {
  id: string
  ticketNumber: string
  status: string
  issueTopic: string | null
  /** ISO string (or Date) of the actual end, if set. */
  actualEnd: string | Date | null
  documentationStatus: string
  description: string | null
  onHoldReason: string | null
  escalationReason: string | null
}

interface Props {
  ticket: Ticket
  issueTopics: string[]
  open: boolean
  /** The status picked in the table; the dialog opens with it selected. */
  initialStatus: string
  /** Preselects the on-hold reason (the ticket page's "Put on hold · Waiting L2"). */
  initialOnHoldReason?: string
  onClose: () => void
  /** ISO end of the reopen window when the ticket can be reopened now, else null. */
  reopenUntil: string | null
}

/** 'yyyy-mm-dd' → a local Date for the DatePicker. */
function toDate(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** A local Date from the DatePicker → 'yyyy-mm-dd' (the format the API receives). */
function toYmd(d: Date | null): string {
  if (!d) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const todayYmd = () => new Date().toISOString().split('T')[0]

export default function StatusDialog({ ticket, issueTopics, open, initialStatus, initialOnHoldReason, onClose, reopenUntil }: Props) {
  const router = useRouter()
  const { toast } = useToast()
  const [status, setStatus] = useState(initialStatus)
  const [issueTopic, setIssueTopic] = useState(ticket.issueTopic ?? '')
  const [actualEnd, setActualEnd] = useState('')
  const [docStatus, setDocStatus] = useState(ticket.documentationStatus)
  const [description, setDescription] = useState(ticket.description ?? '')
  const [onHoldReason, setOnHoldReason] = useState(ticket.onHoldReason ?? '')
  const [escalationReason, setEscalationReason] = useState(ticket.escalationReason ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isDone = status === 'DONE' || status === 'DONE_BY_L2'
  const isOnHold = status === 'ON_HOLD'
  const isEscalated = status === 'ESCALATED_TO_L2'

  // Reset from the ticket each time the dialog opens (not on every refresh while open).
  const openSig = open ? initialStatus : null
  const [seenSig, setSeenSig] = useState<string | null>(null)
  if (openSig !== seenSig) {
    setSeenSig(openSig)
    if (openSig !== null) {
      const end = ticket.actualEnd ? new Date(ticket.actualEnd).toISOString().split('T')[0] : ''
      setStatus(openSig)
      setIssueTopic(ticket.issueTopic ?? '')
      setActualEnd(!end && (openSig === 'DONE' || openSig === 'DONE_BY_L2') ? todayYmd() : end)
      setDocStatus(ticket.documentationStatus)
      setDescription(ticket.description ?? '')
      setOnHoldReason(initialOnHoldReason ?? ticket.onHoldReason ?? '')
      setEscalationReason(ticket.escalationReason ?? '')
      setError(null)
    }
  }

  // Auto-set actual end to today when switching to Done if not already set
  function handleStatusChange(newStatus: string) {
    setStatus(newStatus)
    if ((newStatus === 'DONE' || newStatus === 'DONE_BY_L2') && !actualEnd) {
      setActualEnd(todayYmd())
    }
  }

  async function handleSave() {
    setError(null)

    if (isDone && !issueTopic) { setError('Issue Topic is required when status is Done.'); return }
    if (isDone && !actualEnd) { setError('Actual End date is required when status is Done.'); return }
    if (isDone && (!docStatus || docStatus === 'UNKNOWN')) { setError('Documentation Status is required when status is Done.'); return }
    if (isOnHold && !isOnHoldReason(onHoldReason)) { setError('Choose why the ticket is on hold.'); return }
    if (isOnHold && !description.trim()) { setError('Description is required to justify why the ticket is On Hold.'); return }
    if (isEscalated && !isEscalationReason(escalationReason)) { setError('Choose why the ticket is escalated to L2.'); return }
    if (isEscalated && !description.includes('atlassian.net')) { setError('A Jira link (atlassian.net) is required in the description when escalating to L2.'); return }

    setSaving(true)
    try {
      const body: Record<string, unknown> = { status }
      if (isDone) {
        body.issueTopic = issueTopic
        body.actualEnd = actualEnd
        body.documentationStatus = docStatus
      }
      if (isOnHold || isEscalated) body.description = description
      if (isOnHold) body.onHoldReason = onHoldReason
      if (isEscalated) body.escalationReason = escalationReason

      const res = await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setError(d.error ?? 'Failed to update status')
        return
      }
      onClose()
      toast({ tone: 'success', title: 'Status updated', message: `Ticket ${ticket.ticketNumber} saved.` })
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  // Reopened is offered only while the ticket can be reopened (or when it already is Reopened).
  const statusOptions = CHOOSABLE_STATUS_OPTIONS(ticket.status).filter(o => o.value !== 'REOPENED' || reopenUntil !== null || ticket.status === 'REOPENED')
  const reopenHint = reopenUntil ? `Can be reopened until ${formatWeekdayDayMonth(new Date(reopenUntil))}` : undefined

  const close = () => { if (!saving) onClose() }

  return (
    <>
      <Dialog
        open={open}
        onClose={close}
        title="Update status"
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="font-mono" style={{ color: 'var(--ink)' }}>{ticket.ticketNumber}</span>
            <TicketStatusPill status={ticket.status} />
          </span>
        }
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={handleSave} loading={saving}>Save status</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Select
            label="New status"
            value={status}
            onChange={e => handleStatusChange(e.target.value)}
            options={statusOptions}
            hint={reopenHint}
          />

          {isDone && (
            <div
              className="flex flex-col gap-3"
              style={{ background: 'var(--surface-200)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)' }}
            >
              <p className="eyebrow uppercase" style={{ color: 'var(--ink-muted)', margin: 0 }}>Required for Done</p>

              <Select
                label="Issue topic"
                value={issueTopic}
                onChange={e => setIssueTopic(e.target.value)}
                placeholder="Select issue topic…"
                options={issueTopics}
              />

              <DatePicker
                label="Actual end date"
                locale="en-GB"
                value={toDate(actualEnd)}
                onChange={d => setActualEnd(toYmd(d))}
              />

              <Select
                label="Documentation status"
                value={DOC_OPTIONS.some(o => o.value === docStatus) ? docStatus : ''}
                onChange={e => setDocStatus(e.target.value)}
                placeholder="Select documentation status…"
                options={DOC_OPTIONS}
              />
            </div>
          )}

          {isOnHold && (
            <Select
              label="Why is it on hold?"
              value={onHoldReason}
              onChange={e => setOnHoldReason(e.target.value)}
              placeholder="Choose a reason"
              options={ON_HOLD_REASON_OPTIONS}
              hint={isOnHoldReason(onHoldReason) ? ON_HOLD_REASON[onHoldReason].hint : undefined}
              required
            />
          )}

          {isEscalated && (
            <Select
              label="Escalation reason"
              value={escalationReason}
              onChange={e => setEscalationReason(e.target.value)}
              placeholder="Choose a reason"
              options={ESCALATION_REASON_OPTIONS}
              required
            />
          )}

          {(isOnHold || isEscalated) && (
            <Textarea
              label={isEscalated ? 'Description (Jira link required)' : 'Description: details for the hold'}
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={4}
              placeholder={isEscalated ? 'Include the Jira ticket URL (atlassian.net)…' : 'Add detail to the reason…'}
              hint={isOnHold ? 'Adds detail to the reason. Required.' : undefined}
              error={isEscalated && description && !description.includes('atlassian.net') ? 'Must include a Jira link (atlassian.net)' : undefined}
            />
          )}

          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </>
  )
}
