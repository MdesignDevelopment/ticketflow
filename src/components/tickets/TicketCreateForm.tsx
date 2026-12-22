'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Accordion,
  Alert,
  Button,
  Checkbox,
  Combobox,
  DatePicker,
  MultiSelect,
  Select,
  Spinner,
  TextField,
  Textarea,
} from '@mdesign-solutions/ui'
import { TICKET_STATUS_OPTIONS, URGENCY_OPTIONS } from '@/components/ui/TicketPills'
import { ON_HOLD_REASON, ON_HOLD_REASON_OPTIONS, isOnHoldReason } from '@/lib/on-hold-reasons'
import { ESCALATION_REASON_OPTIONS, isEscalationReason } from '@/lib/escalation-reasons'
import type { TicketFormOptions } from '@/lib/ticket-form'
import type { SavedTicket } from './TicketSavedDialog'

interface Props {
  options: TicketFormOptions
  onSaved: (t: SavedTicket) => void
  onCancel?: () => void
  layout: 'dialog' | 'page'
  /** DOM id of the <form>. In the dialog layout the buttons live in the Dialog footer and point at it with `form=`. */
  formId?: string
  /** Lets a parent that owns the buttons (the dialog footer) show the saving state. */
  onSubmittingChange?: (submitting: boolean) => void
  /** Starting values, e.g. a follow-up ticket copies the partner, place and topics of the one it follows. */
  initial?: TicketPrefill
}

/** Fields a new ticket can start with (a follow-up copies them from the ticket it follows). */
export interface TicketPrefill {
  designPartner?: string
  subcontractor?: string
  popZone?: string[]
  issueTopic?: string[]
  category?: string
  issueType?: string
  description?: string
}

type FieldKey =
  | 'ticketNumber'
  | 'urgency'
  | 'popZone'
  | 'designPartner'
  | 'issueTopic'
  | 'description'
  | 'onHoldReason'
  | 'escalationReason'
  | 'actualEnd'
  | 'documentationStatus'

type Errors = Partial<Record<FieldKey, string>>

/** Order in which the first invalid field gets focus. */
const FIELD_ORDER: FieldKey[] = [
  'ticketNumber',
  'urgency',
  'popZone',
  'designPartner',
  'issueTopic',
  'description',
  'onHoldReason',
  'escalationReason',
  'actualEnd',
  'documentationStatus',
]

/** Fields inside "More fields": an error on one of them opens the accordion. */
const MORE_FIELDS: FieldKey[] = ['onHoldReason', 'escalationReason', 'actualEnd', 'documentationStatus']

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

/** A new ticket can never start as Reopened. */
const CREATE_STATUS_OPTIONS = TICKET_STATUS_OPTIONS.filter(o => o.value !== 'REOPENED')

const DEFAULT_WORKING_DAYS = 3

/** A local Date → yyyy-mm-dd, the string the API expects. */
function dateToIso(d: Date | null): string {
  if (!d) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function startOfToday(): Date {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function addWorkingDays(from: Date, days: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  let added = 0
  while (added < days) {
    d.setDate(d.getDate() + 1)
    const day = d.getDay()
    if (day !== 0 && day !== 6) added++
  }
  return d
}

const sameDay = (a: Date | null, b: Date | null) => !!a && !!b && dateToIso(a) === dateToIso(b)

const fieldId = (key: string) => `tcf-${key}`

export default function TicketCreateForm({ options, onSaved, onCancel, layout, formId = 'ticket-create-form', onSubmittingChange, initial }: Props) {
  const { engineers, partners, popZones, issueTopics, solutionTopics, documentations } = options

  // Required
  const [ticketNumber, setTicketNumber] = useState(options.defaultTicketNumber)
  const [editingId, setEditingId] = useState(false)
  const [fetchingNumber, setFetchingNumber] = useState(false)
  const [urgency, setUrgency] = useState('')
  const [popZone, setPopZone] = useState<string[]>(initial?.popZone ?? [])
  const [designPartner, setDesignPartner] = useState<string | null>(initial?.designPartner || null)
  const [issueTopic, setIssueTopic] = useState<string[]>(initial?.issueTopic ?? [])
  const [description, setDescription] = useState(initial?.description ?? '')

  // More fields
  const [today] = useState(startOfToday)
  const [startDate, setStartDate] = useState<Date | null>(today)
  const [engineerId, setEngineerId] = useState(options.engineerId)
  const [category, setCategory] = useState(initial?.category ?? 'CATEGORY_1')
  const [issueType, setIssueType] = useState(initial?.issueType ?? 'MARLIN_ISSUE')
  const [status, setStatus] = useState('NOT_YET_STARTED')
  const [onHoldReason, setOnHoldReason] = useState('')
  const [escalationReason, setEscalationReason] = useState('')
  const [estimatedEnd, setEstimatedEnd] = useState<Date | null>(() => addWorkingDays(today, DEFAULT_WORKING_DAYS))
  const [actualEnd, setActualEnd] = useState<Date | null>(null)
  const [subcontractor, setSubcontractor] = useState<string | null>(initial?.subcontractor || null)
  const [solutionTopic, setSolutionTopic] = useState<string[]>([])
  const [canUserSolve, setCanUserSolve] = useState(false)
  const [documentationStatus, setDocumentationStatus] = useState('ALREADY_EXISTS')
  const [documentationIds, setDocumentationIds] = useState<string[]>([])
  const [moreOpen, setMoreOpen] = useState<string[]>([])

  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const idInputRef = useRef<HTMLInputElement>(null)
  const numberRequest = useRef(0)

  useEffect(() => {
    if (editingId) idInputRef.current?.focus()
  }, [editingId])

  // Focus the first invalid field once the errors are rendered (and the accordion is open, if needed).
  const focusPending = useRef(false)
  useEffect(() => {
    if (!focusPending.current) return
    focusPending.current = false
    const first = FIELD_ORDER.find(k => errors[k])
    if (!first) return
    const frame = requestAnimationFrame(() => document.getElementById(fieldId(first))?.focus())
    return () => cancelAnimationFrame(frame)
  }, [errors])

  function setSubmittingBoth(v: boolean) {
    setSubmitting(v)
    onSubmittingChange?.(v)
  }

  function clearError(key: FieldKey) {
    setErrors(prev => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  async function handleEngineerChange(id: string) {
    setEngineerId(id)
    const request = ++numberRequest.current
    setFetchingNumber(true)
    try {
      const res = await fetch(`/api/tickets/next-number?engineerId=${encodeURIComponent(id)}`)
      if (res.ok && request === numberRequest.current) {
        const data = await res.json()
        setTicketNumber(data.ticketNumber)
        clearError('ticketNumber')
      }
    } finally {
      if (request === numberRequest.current) setFetchingNumber(false)
    }
  }

  function handleStartDateChange(d: Date | null) {
    setStartDate(d)
    setEstimatedEnd(d ? addWorkingDays(d, DEFAULT_WORKING_DAYS) : null)
  }

  const isDone = status === 'DONE' || status === 'DONE_BY_L2'
  const isOnHold = status === 'ON_HOLD'
  const isEscalated = status === 'ESCALATED_TO_L2'
  const requiredWhenDone = isDone ? 'Required when status is Done' : undefined

  function validate(): Errors {
    const e: Errors = {}
    if (!ticketNumber.trim()) e.ticketNumber = 'Enter a ticket ID.'
    if (!urgency) e.urgency = 'Choose an urgency.'
    if (popZone.length === 0) e.popZone = 'Pick at least one POP zone.'
    if (!designPartner) e.designPartner = 'Choose a design partner.'
    if (issueTopic.length === 0) e.issueTopic = 'Pick at least one issue topic.'
    if (!description.trim()) e.description = 'Describe the issue.'
    else if (status === 'ESCALATED_TO_L2' && !description.includes('atlassian.net')) {
      e.description = 'Add the Jira link (atlassian.net) to the description when escalating to L2.'
    }
    if (isOnHold && !isOnHoldReason(onHoldReason)) e.onHoldReason = 'Choose why the ticket is on hold.'
    if (isEscalated && !isEscalationReason(escalationReason)) e.escalationReason = 'Choose why the ticket is escalated to L2.'
    if (isDone && !actualEnd) e.actualEnd = 'Add the actual end date when the status is Done.'
    if (isDone && (!documentationStatus || documentationStatus === 'UNKNOWN')) {
      e.documentationStatus = 'Choose the documentation status when the status is Done.'
    }
    return e
  }

  async function handleSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    if (submitting) return
    setServerError('')

    const found = validate()
    setErrors(found)
    if (Object.keys(found).length > 0) {
      // Show errors that sit inside "More fields".
      if (MORE_FIELDS.some(k => found[k])) setMoreOpen(['more'])
      focusPending.current = true
      return
    }

    // Same names and formats as before: comma-joined lists, yyyy-mm-dd dates, YES/NO.
    const body: Record<string, string> = {
      ticketNumber: ticketNumber.trim(),
      startDate: dateToIso(startDate),
      estimatedEnd: dateToIso(estimatedEnd),
      actualEnd: dateToIso(actualEnd),
      category,
      issueType,
      urgency,
      status,
      popZone: popZone.join(', '),
      designPartner: designPartner ?? '',
      subcontractor: subcontractor ?? '',
      description,
      canUserSolve: canUserSolve ? 'YES' : 'NO',
      documentationStatus,
      engineerId,
      issueTopic: issueTopic.join(', '),
      solutionTopic: solutionTopic.join(', '),
      documentationIds: documentationIds.join(', '),
    }
    if (isOnHold) body.onHoldReason = onHoldReason
    if (isEscalated) body.escalationReason = escalationReason

    setSubmittingBoth(true)
    try {
      const res = await fetch('/api/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        if (res.status === 409) {
          setErrors({ ticketNumber: 'This ticket number already exists.' })
          focusPending.current = true
        } else {
          setServerError(d.error ?? 'The ticket could not be saved.')
        }
        setSubmittingBoth(false)
        return
      }
      const ticket = await res.json()
      const engineer = engineers.find(eng => eng.id === engineerId)
      // The parent swaps to the success view; the form stays in its saving state until then.
      onSaved({ id: ticket.id, number: ticket.ticketNumber, engineerName: engineer?.name ?? 'LLD Support' })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'The ticket could not be saved.')
      setSubmittingBoth(false)
    }
  }

  const engineerOpts = engineers.map(e => ({ value: e.id, label: e.name }))
  const documentationOpts = documentations.map(d => ({
    value: d.id,
    label: d.title,
    textValue: d.title + (d.section ? ` — ${d.section}` : ''),
    description: d.section ?? undefined,
  }))

  // What the ticket gets if "More fields" stays closed.
  const labelOf = (opts: { value: string; label: string }[], v: string) => opts.find(o => o.value === v)?.label ?? v
  const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const defaultsSummary = [
    !startDate ? 'No start date' : sameDay(startDate, today) ? 'Starts today' : `Starts ${fmt(startDate)}`,
    engineerId === options.engineerId ? 'Assigned to you' : `Assigned to ${engineers.find(e => e.id === engineerId)?.name ?? 'another engineer'}`,
    labelOf(TICKET_STATUS_OPTIONS, status),
    labelOf(CATEGORY_OPTIONS, category),
    labelOf(ISSUE_TYPE_OPTIONS, issueType),
    !estimatedEnd
      ? 'No due date'
      : startDate && sameDay(estimatedEnd, addWorkingDays(startDate, DEFAULT_WORKING_DAYS))
        ? `Due in ${DEFAULT_WORKING_DAYS} working days`
        : `Due ${fmt(estimatedEnd)}`,
  ].join(' · ')

  const moreFields = (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <DatePicker
        id={fieldId('startDate')}
        label="Start Date"
        locale="en-GB"
        required
        value={startDate}
        onChange={handleStartDateChange}
      />

      <Select
        id={fieldId('engineerId')}
        label="Engineer"
        value={engineerId}
        required
        options={engineerOpts}
        onChange={e => handleEngineerChange(e.target.value)}
      />

      <Select id={fieldId('category')} label="Category" value={category} required options={CATEGORY_OPTIONS} onChange={e => setCategory(e.target.value)} />

      <Select id={fieldId('issueType')} label="Issue Type" value={issueType} required options={ISSUE_TYPE_OPTIONS} onChange={e => setIssueType(e.target.value)} />

      <Select
        id={fieldId('status')}
        label="Status"
        value={status}
        required
        options={CREATE_STATUS_OPTIONS}
        onChange={e => {
          setStatus(e.target.value)
          clearError('onHoldReason')
          clearError('escalationReason')
          clearError('actualEnd')
          clearError('documentationStatus')
        }}
      />

      {isOnHold && (
        <Select
          id={fieldId('onHoldReason')}
          label="Why is it on hold?"
          value={onHoldReason}
          onChange={e => { setOnHoldReason(e.target.value); clearError('onHoldReason') }}
          placeholder="Choose a reason"
          options={ON_HOLD_REASON_OPTIONS}
          hint={isOnHoldReason(onHoldReason) ? ON_HOLD_REASON[onHoldReason].hint : undefined}
          error={errors.onHoldReason}
          required
        />
      )}

      {isEscalated && (
        <Select
          id={fieldId('escalationReason')}
          label="Escalation reason"
          value={escalationReason}
          onChange={e => { setEscalationReason(e.target.value); clearError('escalationReason') }}
          placeholder="Choose a reason"
          options={ESCALATION_REASON_OPTIONS}
          error={errors.escalationReason}
          required
        />
      )}

      <DatePicker
        id={fieldId('estimatedEnd')}
        label="Estimated End"
        locale="en-GB"
        optional
        value={estimatedEnd}
        onChange={setEstimatedEnd}
      />

      <DatePicker
        id={fieldId('actualEnd')}
        label="Actual End"
        locale="en-GB"
        optional={!isDone}
        hint={requiredWhenDone}
        error={errors.actualEnd}
        value={actualEnd}
        onChange={d => { setActualEnd(d); clearError('actualEnd') }}
      />

      <Combobox
        id={fieldId('subcontractor')}
        label="Subcontractor"
        optional
        options={partners}
        value={subcontractor}
        onChange={setSubcontractor}
        placeholder="None"
      />

      <MultiSelect
        id={fieldId('solutionTopic')}
        label="Solution Topic"
        optional
        options={solutionTopics}
        value={solutionTopic}
        onChange={setSolutionTopic}
        placeholder="Select solution topics…"
      />

      <div className="flex items-center">
        <Checkbox
          label="The user can solve it themselves"
          checked={canUserSolve}
          onChange={e => setCanUserSolve(e.target.checked)}
        />
      </div>

      <Select
        id={fieldId('documentationStatus')}
        label="Documentation"
        value={documentationStatus}
        options={DOCUMENTATION_STATUS_OPTIONS}
        hint={requiredWhenDone}
        error={errors.documentationStatus}
        onChange={e => { setDocumentationStatus(e.target.value); clearError('documentationStatus') }}
      />

      <MultiSelect
        id={fieldId('documentationIds')}
        className="md:col-span-2"
        label="Documentation (Knowledge Base)"
        optional
        options={documentationOpts}
        value={documentationIds}
        onChange={setDocumentationIds}
        placeholder="Select documentation links…"
      />
    </div>
  )

  return (
    <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* The Edit ID button sits beside the field, not in its `suffix`: the DS suffix slot has
            pointer-events: none (it's for static text), so a button there can't be clicked. */}
        <div className="flex items-start gap-2 min-w-0">
          <TextField
            ref={idInputRef}
            id={fieldId('ticketNumber')}
            className="flex-1 min-w-0"
            label="Ticket ID"
            value={ticketNumber}
            onChange={e => { setTicketNumber(e.target.value); clearError('ticketNumber') }}
            readOnly={!editingId}
            error={errors.ticketNumber}
            hint={editingId ? 'Type the ticket number, then press Done.' : undefined}
            style={{ fontFamily: 'var(--font-mono)' }}
            suffix={fetchingNumber ? <Spinner size="sm" label="Getting the next number for this engineer" /> : undefined}
          />
          {/* Lined up with the input box: DS label line (20px) + field gap (--space-2). */}
          <span className="shrink-0" style={{ marginTop: 'calc(20px + var(--space-2))' }}>
            <Button
              type="button"
              variant="secondary"
              iconStart={editingId ? 'check' : 'pencil'}
              aria-pressed={editingId}
              onClick={() => setEditingId(v => !v)}
            >
              {editingId ? 'Done' : 'Edit ID'}
            </Button>
          </span>
        </div>

        <Select
          id={fieldId('urgency')}
          label="Urgency"
          value={urgency}
          placeholder="Choose urgency"
          options={URGENCY_FORM_OPTIONS}
          required
          error={errors.urgency}
          onChange={e => { setUrgency(e.target.value); clearError('urgency') }}
        />

        <MultiSelect
          id={fieldId('popZone')}
          label="POP Zone"
          options={popZones}
          value={popZone}
          onChange={v => { setPopZone(v); clearError('popZone') }}
          placeholder="Select zones…"
          error={errors.popZone}
        />

        <Combobox
          id={fieldId('designPartner')}
          label="Design Partner"
          options={partners}
          value={designPartner}
          onChange={v => { setDesignPartner(v); clearError('designPartner') }}
          placeholder="Select partner…"
          error={errors.designPartner}
        />

        <MultiSelect
          id={fieldId('issueTopic')}
          className="md:col-span-2"
          label="Issue Topic"
          options={issueTopics}
          value={issueTopic}
          onChange={v => { setIssueTopic(v); clearError('issueTopic') }}
          placeholder="Select issue topics…"
          hint={requiredWhenDone}
          error={errors.issueTopic}
        />

        <Textarea
          id={fieldId('description')}
          className="md:col-span-2"
          label="Description"
          required
          value={description}
          onChange={e => { setDescription(e.target.value); clearError('description') }}
          placeholder={isOnHold ? 'Add detail to the reason…' : 'Describe the issue in detail…'}
          hint={isOnHold ? 'Adds detail to the reason. Required when on hold.' : undefined}
          error={errors.description}
        />
      </div>

      <div className="flex flex-col gap-2">
        <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>
          {defaultsSummary}
        </p>
        <Accordion
          id="tcf-more"
          headingLevel={3}
          value={moreOpen}
          onChange={setMoreOpen}
          items={[{ id: 'more', title: 'More fields', meta: 'Optional', content: moreFields }]}
        />
      </div>

      {serverError && (
        <Alert tone="danger" title="Ticket not saved" onClose={() => setServerError('')}>
          {serverError}
        </Alert>
      )}

      {layout === 'page' && (
        <div className="flex items-center justify-end gap-3">
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" variant="primary" iconStart="check" loading={submitting}>
            Save ticket
          </Button>
        </div>
      )}
    </form>
  )
}
