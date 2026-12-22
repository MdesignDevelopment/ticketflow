'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Combobox,
  DatePicker,
  Dialog,
  MultiSelect,
  Select,
  TextField,
  Textarea,
  useToast,
} from '@mdesign-solutions/ui'
import { TICKET_STATUS_OPTIONS, URGENCY_OPTIONS } from '@/components/ui/TicketPills'
import { ESCALATION_REASON_OPTIONS, isEscalationReason } from '@/lib/escalation-reasons'
import { formatWeekdayDayMonth } from '@/lib/business-days'
import { ON_HOLD_REASON, ON_HOLD_REASON_OPTIONS, isOnHoldReason } from '@/lib/on-hold-reasons'

type TicketData = {
  id: string
  ticketNumber: string
  startDate: Date | string
  estimatedEnd: Date | string | null
  actualEnd: Date | string | null
  category: string
  issueType: string
  urgency: string
  status: string
  popZone: string
  designPartner: string
  subcontractor: string | null
  description: string | null
  onHoldReason: string | null
  escalationReason: string | null
  canUserSolve: string
  documentationStatus: string
  documentations: { id: string; title: string }[]
  isValidTicket: boolean
  isOutlier: boolean
  issueTopic: string | null
  solutionTopic: string | null
  engineerId: string
  engineer: { id: string; name: string }
  coEngineers: { id: string; name: string }[]
}

type Props = {
  ticket: TicketData
  documentations: { id: string; title: string; section: string | null }[]
  engineers: { id: string; name: string }[]
  popZones: string[]
  issueTopics: string[]
  solutionTopics: string[]
  partners: string[]
  /** ISO end of the reopen window when the ticket can be reopened now, else null. */
  reopenUntil: string | null
  /** Admin or the ticket's owner: may change the co-engineers. */
  canManageCoEngineers: boolean
  /** Active engineers and admins who can be co-engineers. */
  coEngineerOptions: { id: string; name: string }[]
}

/** The data the edit dialog needs, without its open/close wiring (see TicketEditProvider). */
export type TicketEditData = Props

/** Fields that can carry a validation message. */
type ErrorField = 'issueTopic' | 'actualEnd' | 'documentationStatus' | 'description' | 'designPartner' | 'onHoldReason' | 'escalationReason'

const FORM_ID = 'ticket-edit-form'

const CATEGORY_OPTIONS = [
  { value: 'CATEGORY_1', label: 'Category 1' },
  { value: 'CATEGORY_2', label: 'Category 2' },
  { value: 'CATEGORY_3', label: 'Category 3' },
]

const ISSUE_TYPE_OPTIONS = [
  { value: 'MARLIN_ISSUE', label: 'Marlin issue' },
  { value: 'COMSOF_ISSUE', label: 'Comsof issue' },
]

/** The form offers Low / Medium / High only. */
const URGENCY_FORM_OPTIONS = URGENCY_OPTIONS.filter(o => o.value !== 'NOT_SPECIFIED')

const DOCUMENTATION_STATUS_OPTIONS = [
  { value: 'ALREADY_EXISTS', label: 'Already exists' },
  { value: 'NOT_NEEDED', label: 'Not needed' },
  { value: 'WILL_CREATE', label: 'Will create' },
  { value: 'CREATED', label: 'Created' },
]

function toDateInput(val: Date | string | null) {
  if (!val) return ''
  return new Date(val).toISOString().substring(0, 10)
}

/** yyyy-mm-dd → a local Date (the DatePicker works in local days). */
function isoToDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** A local Date → yyyy-mm-dd. */
function dateToIso(d: Date | null): string {
  if (!d) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The "Edit ticket" dialog. Mounted only while open, so every open starts from the ticket as saved. */
export default function TicketEditForm({ ticket, documentations, engineers, popZones, issueTopics, solutionTopics, partners, reopenUntil, canManageCoEngineers, coEngineerOptions, onClose }: Props & { onClose: () => void }) {
  const router = useRouter()
  const { toast } = useToast()
  const setOpen = (open: false) => { if (!open) onClose() }
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<ErrorField | null>(null)

  const [form, setForm] = useState({
    ticketNumber: ticket.ticketNumber,
    startDate: toDateInput(ticket.startDate),
    estimatedEnd: toDateInput(ticket.estimatedEnd),
    actualEnd: toDateInput(ticket.actualEnd),
    category: ticket.category,
    issueType: ticket.issueType,
    urgency: ticket.urgency,
    status: ticket.status,
    designPartner: ticket.designPartner,
    subcontractor: ticket.subcontractor ?? '',
    description: ticket.description ?? '',
    onHoldReason: ticket.onHoldReason ?? '',
    escalationReason: ticket.escalationReason ?? '',
    canUserSolve: ticket.canUserSolve,
    documentationStatus: ticket.documentationStatus,
    isValidTicket: ticket.isValidTicket,
    isOutlier: ticket.isOutlier,
    engineerId: ticket.engineerId,
  })

  // Multi-select state (arrays); sent comma-joined, as before.
  const [selectedPopZones, setSelectedPopZones] = useState<string[]>(() =>
    ticket.popZone ? ticket.popZone.split(', ').filter(Boolean) : []
  )
  const [selectedIssueTopics, setSelectedIssueTopics] = useState<string[]>(() =>
    ticket.issueTopic ? ticket.issueTopic.split(', ').filter(Boolean) : []
  )
  const [selectedSolutionTopics, setSelectedSolutionTopics] = useState<string[]>(() =>
    ticket.solutionTopic ? ticket.solutionTopic.split(', ').filter(Boolean) : []
  )
  const [selectedDocumentations, setSelectedDocumentations] = useState<string[]>(() =>
    ticket.documentations.map(d => d.id)
  )
  const [selectedCoEngineers, setSelectedCoEngineers] = useState<string[]>(() => ticket.coEngineers.map(c => c.id))

  function set(field: string, value: string | boolean) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function fail(field: ErrorField, message: string) {
    setErrorField(field)
    setError(message)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setErrorField(null)
    startTransition(async () => {
      try {
        const body: Record<string, unknown> = {
          ...form,
          startDate: form.startDate || undefined,
          estimatedEnd: form.estimatedEnd || undefined,
          actualEnd: form.actualEnd || undefined,
          subcontractor: form.subcontractor || undefined,
          popZone: selectedPopZones.join(', '),
          issueTopic: selectedIssueTopics.join(', ') || undefined,
          solutionTopic: selectedSolutionTopics.join(', ') || undefined,
          documentationIds: selectedDocumentations,
          onHoldReason: form.onHoldReason || undefined,
          escalationReason: form.escalationReason || undefined,
          // Only admins and the owner may send it; the owner is never their own co-engineer.
          ...(canManageCoEngineers ? { coEngineerIds: selectedCoEngineers.filter(i => i !== form.engineerId) } : {}),
        }

        const isDone = form.status === 'DONE' || form.status === 'DONE_BY_L2'
        const isOnHold = form.status === 'ON_HOLD'
        const isEscalated = form.status === 'ESCALATED_TO_L2'
        // Was enforced by the native required <select>; the Combobox has no native required check.
        if (!form.designPartner) { fail('designPartner', 'Design Partner is required.'); return }
        if (isDone && !body.issueTopic) { fail('issueTopic', 'Issue Topic is required when status is Done.'); return }
        if (isDone && !body.actualEnd) { fail('actualEnd', 'Actual End date is required when status is Done.'); return }
        if (isDone && (!body.documentationStatus || body.documentationStatus === 'UNKNOWN')) { fail('documentationStatus', 'Documentation Status is required when status is Done.'); return }
        if (isOnHold && !isOnHoldReason(form.onHoldReason)) { fail('onHoldReason', 'Choose why the ticket is on hold.'); return }
        // Only when the ticket enters L2: editing other fields of a ticket already at L2 is never blocked.
        if (isEscalated && ticket.status !== 'ESCALATED_TO_L2' && !isEscalationReason(form.escalationReason)) { fail('escalationReason', 'Choose why the ticket is escalated to L2.'); return }
        if (isOnHold && !form.description?.trim()) { fail('description', 'Description is required to justify why the ticket is On Hold.'); return }
        const res = await fetch(`/api/tickets/${ticket.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          toast({ tone: 'danger', title: 'Ticket not saved', message: data.error ?? 'Failed to update ticket' })
          return
        }
        setOpen(false)
        toast({ tone: 'success', title: 'Ticket saved', message: `${form.ticketNumber} is up to date.` })
        router.refresh()
      } catch {
        toast({ tone: 'danger', title: 'Ticket not saved', message: 'Network error' })
      }
    })
  }

  const isDoneStatus = form.status === 'DONE' || form.status === 'DONE_BY_L2'
  const isOnHold = form.status === 'ON_HOLD'
  const isEscalated = form.status === 'ESCALATED_TO_L2'
  const requiredWhenDone = isDoneStatus ? 'Required when status is Done' : undefined
  const fieldError = (field: ErrorField) => (errorField === field ? error ?? undefined : undefined)

  const missingJiraLink = form.status === 'ESCALATED_TO_L2' && !form.description?.includes('atlassian.net')
    ? 'A Jira link (atlassian.net) is required when escalating to L2.'
    : undefined

  // Reopened is offered only while the ticket can be reopened (or when it already is Reopened).
  const canReopenNow = reopenUntil !== null
  const statusOptions = TICKET_STATUS_OPTIONS.filter(o => o.value !== 'REOPENED' || canReopenNow || ticket.status === 'REOPENED')
  const reopenHint = reopenUntil ? `Can be reopened until ${formatWeekdayDayMonth(new Date(reopenUntil))}` : undefined

  const engineerOpts = engineers.map(eng => ({ value: eng.id, label: eng.name }))
  // Current co-engineers stay listed even if their account was deactivated since; the owner is left out.
  const coEngineerOpts = [
    ...coEngineerOptions,
    ...ticket.coEngineers.filter(c => !coEngineerOptions.some(o => o.id === c.id)),
  ]
    .filter(u => u.id !== form.engineerId)
    .map(u => ({ value: u.id, label: u.name }))
  const documentationOpts = documentations.map(d => ({
    value: d.id,
    label: d.title,
    textValue: d.title + (d.section ? ` — ${d.section}` : ''),
    description: d.section ?? undefined,
  }))

  return (
    <>
      <Dialog
        open
        size="lg"
        className="tf-dialog-scroll"
        title={<>Edit ticket <span className="font-mono">{ticket.ticketNumber}</span></>}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form={FORM_ID} variant="primary" iconStart="check" loading={isPending}>
              Save changes
            </Button>
          </>
        }
      >
        <form id={FORM_ID} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Card eyebrow="01" title="Basic info" titleAs="h3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <TextField
                label="Ticket ID"
                value={form.ticketNumber}
                onChange={e => set('ticketNumber', e.target.value)}
                required
                style={{ fontFamily: 'var(--font-mono)' }}
              />
              <DatePicker
                label="Start Date"
                locale="en-GB"
                required
                value={isoToDate(form.startDate)}
                onChange={d => set('startDate', dateToIso(d))}
              />
              <Select
                label="Owner"
                value={form.engineerId}
                onChange={e => set('engineerId', e.target.value)}
                options={engineerOpts}
                hint="The engineer the ticket belongs to. To bring in help, add a co-engineer."
              />
              {canManageCoEngineers && (
                <MultiSelect
                  label="Co-engineers"
                  optional
                  options={coEngineerOpts}
                  value={selectedCoEngineers.filter(i => i !== form.engineerId)}
                  onChange={setSelectedCoEngineers}
                  placeholder="Nobody else yet"
                  hint="Engineers who work on the fix with the owner."
                />
              )}
              <Select
                label="Category"
                value={form.category}
                onChange={e => set('category', e.target.value)}
                options={CATEGORY_OPTIONS}
              />
              <Select
                label="Issue Type"
                value={form.issueType}
                onChange={e => set('issueType', e.target.value)}
                options={ISSUE_TYPE_OPTIONS}
              />
              <Select
                label="Urgency"
                optional
                value={form.urgency}
                onChange={e => set('urgency', e.target.value)}
                options={URGENCY_FORM_OPTIONS}
              />
              <Select
                label="Status"
                value={form.status}
                onChange={e => {
                  const s = e.target.value
                  set('status', s)
                  if ((s === 'DONE' || s === 'DONE_BY_L2') && !form.actualEnd) {
                    set('actualEnd', new Date().toISOString().split('T')[0])
                  }
                }}
                options={statusOptions}
                hint={reopenHint}
              />
              {isOnHold && (
                <Select
                  label="Why is it on hold?"
                  value={form.onHoldReason}
                  onChange={e => set('onHoldReason', e.target.value)}
                  placeholder="Choose a reason"
                  options={ON_HOLD_REASON_OPTIONS}
                  hint={isOnHoldReason(form.onHoldReason) ? ON_HOLD_REASON[form.onHoldReason].hint : undefined}
                  error={fieldError('onHoldReason')}
                  required
                />
              )}
              {isEscalated && (
                <Select
                  label="Escalation reason"
                  value={form.escalationReason}
                  onChange={e => set('escalationReason', e.target.value)}
                  placeholder="Choose a reason"
                  options={ESCALATION_REASON_OPTIONS}
                  error={fieldError('escalationReason')}
                  required
                />
              )}
              <DatePicker
                label="Estimated End"
                locale="en-GB"
                optional
                value={isoToDate(form.estimatedEnd)}
                onChange={d => set('estimatedEnd', dateToIso(d))}
              />
              <DatePicker
                label="Actual End"
                locale="en-GB"
                optional={!isDoneStatus}
                value={isoToDate(form.actualEnd)}
                onChange={d => set('actualEnd', dateToIso(d))}
                hint={requiredWhenDone}
                error={fieldError('actualEnd')}
              />
            </div>
          </Card>

          <Card eyebrow="02" title="Location and partners" titleAs="h3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <MultiSelect
                className="md:col-span-2"
                label="POP Zone"
                options={popZones}
                value={selectedPopZones}
                onChange={setSelectedPopZones}
                placeholder="Select zones…"
              />
              <Combobox
                label="Design Partner"
                options={partners}
                value={form.designPartner || null}
                onChange={v => set('designPartner', v ?? '')}
                placeholder="Select partner…"
                error={fieldError('designPartner')}
              />
              <Combobox
                label="Subcontractor"
                optional
                options={partners}
                value={form.subcontractor || null}
                onChange={v => set('subcontractor', v ?? '')}
                placeholder="None"
              />
            </div>
          </Card>

          <Card eyebrow="03" title="Issue and solution" titleAs="h3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <MultiSelect
                label="Issue Topic"
                optional={!isDoneStatus}
                options={issueTopics}
                value={selectedIssueTopics}
                onChange={setSelectedIssueTopics}
                placeholder="Select issue topics…"
                hint={requiredWhenDone}
                error={fieldError('issueTopic')}
              />
              <MultiSelect
                label="Solution Topic"
                optional
                options={solutionTopics}
                value={selectedSolutionTopics}
                onChange={setSelectedSolutionTopics}
                placeholder="Select solution topics…"
              />

              <Textarea
                className="md:col-span-2"
                label="Description"
                optional={!isOnHold}
                rows={5}
                value={form.description}
                onChange={e => set('description', e.target.value)}
                placeholder={isOnHold ? 'Required: add detail to the reason…' : 'Describe the issue in detail…'}
                hint={isOnHold ? 'Adds detail to the reason. Required when on hold.' : undefined}
                error={fieldError('description') ?? missingJiraLink}
              />

              <div className="flex items-center">
                <Checkbox
                  label="The user can solve it themselves"
                  checked={form.canUserSolve === 'YES'}
                  onChange={e => set('canUserSolve', e.target.checked ? 'YES' : 'NO')}
                />
              </div>

              <Select
                label="Documentation"
                value={form.documentationStatus}
                onChange={e => set('documentationStatus', e.target.value)}
                options={DOCUMENTATION_STATUS_OPTIONS}
                hint={requiredWhenDone}
                error={fieldError('documentationStatus')}
              />

              <MultiSelect
                className="md:col-span-2"
                label="Documentation (Knowledge Base)"
                optional
                options={documentationOpts}
                value={selectedDocumentations}
                onChange={setSelectedDocumentations}
                placeholder="Select documentation links…"
              />

              <div className="md:col-span-2 flex flex-wrap gap-6">
                <Checkbox
                  label="Valid ticket"
                  checked={form.isValidTicket}
                  onChange={e => set('isValidTicket', e.target.checked)}
                />
                <Checkbox
                  label="Outlier"
                  checked={form.isOutlier}
                  onChange={e => set('isOutlier', e.target.checked)}
                />
              </div>
            </div>
          </Card>

          {error && (
            <Alert tone="danger" title="Check the form" onClose={() => { setError(null); setErrorField(null) }}>
              {error}
            </Alert>
          )}
        </form>
      </Dialog>
    </>
  )
}
