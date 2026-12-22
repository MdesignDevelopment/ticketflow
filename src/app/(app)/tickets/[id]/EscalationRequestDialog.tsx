'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Callout, Checkbox, Dialog, Select, TextField, Textarea, useToast } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import { ESCALATION_REASON_OPTIONS, isEscalationReason, type EscalationReason } from '@/lib/escalation-reasons'
import { JUSTIFICATION_MIN_LENGTH, evidenceErrors, type Evidence } from '@/lib/escalation/evidence'
import { OVERRIDE_MIN_LENGTH } from '@/lib/escalation/request'
import { jiraUrl } from '@/lib/jira-link'
import { missingPartLines } from './escalation-view'

/** What "Request L2" needs. Null when the viewer can't request L2 on this ticket. */
export interface RequestL2Data {
  ticketId: string
  ticketNumber: string
  /** The last request was sent back: the new one says what changed. */
  sentBack: boolean
  /** A Solution linked to another ticket that shares a topic with this one. */
  solution: { id: string; title: string } | null
  /**
   * Admins only, when the description has no Jira link: an admin's request approves itself when nobody else may
   * review it, and that needs the Jira link.
   */
  askJira: boolean
}

type TextKey = Exclude<keyof Evidence, 'solutionLookedAt'>
type FieldSpec = { key: TextKey; label: string; long?: boolean }

/** The evidence each reason asks for, in the order shown. "What I already tried" comes after, for every reason. */
const FIELDS: Record<EscalationReason, FieldSpec[]> = {
  NEEDS_L2_RIGHTS: [{ key: 'missingPermission', label: 'Which action or permission is missing?' }],
  NEEDS_L2_TOOLING: [
    { key: 'tool', label: 'Which tool?' },
    { key: 'toolNeed', label: 'What must it do?' },
  ],
  SYSTEM_BUG: [
    { key: 'steps', label: 'Steps to reproduce', long: true },
    { key: 'expectedActual', label: 'Expected and actual result', long: true },
  ],
  MARLIN_DATA_ISSUE: [{ key: 'recordId', label: 'Affected record or object ID' }],
  OTHER: [{ key: 'justification', label: 'Why does it need L2?', long: true }],
}

const SOLUTIONS_HREF = '/library?tab=solutions'

type Rework = { parts: string[]; solutionHint: { id: string; title: string } | null }

export default function EscalationRequestDialog({
  data, open, onClose, onHold,
}: {
  data: RequestL2Data
  open: boolean
  onClose: () => void
  /** Opens the status dialog on On hold · Waiting L2. */
  onHold: (() => void) | null
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [reason, setReason] = useState('')
  const [text, setText] = useState<Partial<Record<TextKey, string>>>({})
  const [lookedAt, setLookedAt] = useState(false)
  const [whatChanged, setWhatChanged] = useState('')
  const [override, setOverride] = useState('')
  const [jira, setJira] = useState('')
  const [rework, setRework] = useState<Rework | null>(null)
  const [checked, setChecked] = useState(false)
  const [serverErrors, setServerErrors] = useState<Partial<Record<keyof Evidence, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const validReason = isEscalationReason(reason) ? reason : null
  const fields = validReason ? FIELDS[validReason] : []
  const evidence: Evidence = {
    tried: text.tried ?? '',
    ...Object.fromEntries(fields.map(f => [f.key, text[f.key] ?? ''])),
    ...(data.solution ? { solutionLookedAt: lookedAt ? data.solution.id : null } : {}),
  }
  const errors = checked && validReason ? { ...evidenceErrors(validReason, evidence), ...serverErrors } : serverErrors
  const reasonError = checked && !validReason ? 'Choose why the ticket needs L2.' : undefined
  const whatChangedError = checked && data.sentBack && !whatChanged.trim() ? 'Say what changed since it was sent back.' : undefined
  // In a Rework answer the note is optional: without it the request is scored again as it now stands.
  const overrideShort = !!rework && override.trim() !== '' && override.trim().length < OVERRIDE_MIN_LENGTH
  const overrideError = checked && overrideShort ? `Write at least ${OVERRIDE_MIN_LENGTH} characters.` : undefined
  // Optional, but when given it must be a Jira (atlassian.net) link, as the server reads it.
  const jiraBad = data.askJira && jira.trim() !== '' && !jiraUrl(jira)
  const jiraError = checked && jiraBad ? 'Paste a Jira ticket link (atlassian.net).' : undefined

  function setField(key: TextKey, value: string) {
    setText(t => ({ ...t, [key]: value }))
    setServerErrors(e => ({ ...e, [key]: undefined }))
  }

  function reset() {
    setReason(''); setText({}); setLookedAt(false); setWhatChanged(''); setOverride(''); setJira('')
    setRework(null); setChecked(false); setServerErrors({}); setError(null)
  }

  function close() {
    if (saving) return
    reset()
    onClose()
  }

  async function send() {
    setChecked(true)
    setError(null)
    if (!validReason) return
    if (Object.keys(evidenceErrors(validReason, evidence)).length > 0) return
    if (data.sentBack && !whatChanged.trim()) return
    if (overrideShort || jiraBad) return

    setSaving(true)
    try {
      const res = await fetch(`/api/tickets/${data.ticketId}/escalation-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: validReason,
          evidence,
          ...(data.sentBack ? { whatChanged: whatChanged.trim() } : {}),
          ...(rework && override.trim() ? { override: override.trim() } : {}),
          ...(data.askJira && jira.trim() ? { jiraLink: jira.trim() } : {}),
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (res.status === 422 && d.rework) {
        setRework({ parts: Array.isArray(d.parts) ? d.parts : [], solutionHint: d.solutionHint ?? null })
        setChecked(false)
        return
      }
      if (!res.ok) {
        if (d.errors && typeof d.errors === 'object') setServerErrors(d.errors)
        else setError(d.error ?? 'The request was not sent. Try again.')
        return
      }
      reset()
      onClose()
      toast({
        tone: 'success',
        title: `L2 requested for ${data.ticketNumber}`,
        message: d.state === 'APPROVED' ? 'It was approved and the ticket is now at L2.' : 'A reviewer decides whether it goes to L2. You keep the ticket meanwhile.',
      })
      router.refresh()
    } catch {
      setError('Network error. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const hint = rework?.solutionHint ?? null
  const reworkLines = rework ? missingPartLines(rework.parts) : []

  return (
    <Dialog
      open={open}
      size="lg"
      title={<>Request L2 for <span className="font-mono">{data.ticketNumber}</span></>}
      description="A reviewer checks the request before the ticket goes to L2. You keep the ticket until then."
      onClose={close}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>Cancel</Button>
          <Button variant="primary" iconStart="send" loading={saving} onClick={send}>Send request</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Callout tone="tip">
          <span className="flex flex-col gap-2 items-start">
            <span>Only need an answer from L2? Put the ticket On hold · Waiting L2 and keep it.</span>
            {onHold && (
              <Button variant="secondary" size="sm" iconStart="clock" onClick={() => { close(); onHold() }}>
                Put on hold · Waiting L2
              </Button>
            )}
          </span>
        </Callout>

        <Select
          label="Why does it need L2?"
          value={reason}
          onChange={e => { setReason(e.target.value); setServerErrors({}) }}
          placeholder="Choose a reason"
          options={ESCALATION_REASON_OPTIONS}
          error={reasonError}
          required
        />

        {fields.map(f => {
          const common = {
            label: f.label,
            value: text[f.key] ?? '',
            error: errors[f.key],
            required: true,
          }
          if (f.key === 'justification') {
            const len = (text.justification ?? '').trim().length
            return (
              <Textarea
                key={f.key}
                {...common}
                rows={5}
                onChange={e => setField(f.key, e.target.value)}
                hint={`At least ${JUSTIFICATION_MIN_LENGTH} characters. ${len} so far.`}
              />
            )
          }
          return f.long
            ? <Textarea key={f.key} {...common} rows={4} onChange={e => setField(f.key, e.target.value)} />
            : <TextField key={f.key} {...common} onChange={e => setField(f.key, e.target.value)} />
        })}

        {validReason && (
          <Textarea
            label="What I already tried"
            value={text.tried ?? ''}
            onChange={e => setField('tried', e.target.value)}
            rows={4}
            error={errors.tried}
            required
          />
        )}

        {data.sentBack && (
          <Textarea
            label="What changed since it was sent back?"
            value={whatChanged}
            onChange={e => setWhatChanged(e.target.value)}
            rows={3}
            error={whatChangedError}
            required
          />
        )}

        {data.askJira && (
          <TextField
            label="Jira ticket link (optional)"
            type="url"
            inputMode="url"
            value={jira}
            onChange={e => setJira(e.target.value)}
            placeholder="https://…atlassian.net/browse/…"
            hint="Needed when nobody else can review this request: it is then approved straight away."
            error={jiraError}
          />
        )}

        {data.solution && (
          <div className="flex flex-col gap-2">
            <p className="body-sm" style={{ margin: 0, color: 'var(--ink-muted)' }}>
              The Library has a solution for this topic: <AppLink href={SOLUTIONS_HREF}>{data.solution.title}</AppLink>
            </p>
            <Checkbox label="I read it and it does not fix this ticket" checked={lookedAt} onChange={e => setLookedAt(e.target.checked)} />
          </div>
        )}

        {rework && (
          <>
            <Alert tone="warning" title="This request is not ready for L2 yet">
              <span className="flex flex-col gap-2">
                {reworkLines.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: 'var(--space-3)' }}>
                    {reworkLines.map(l => <li key={l}>{l}</li>)}
                  </ul>
                )}
                {hint && <span>Solution to check: <AppLink href={SOLUTIONS_HREF}>{hint.title}</AppLink></span>}
                <span>Add what is missing, or say why it still needs L2.</span>
              </span>
            </Alert>
            <Textarea
              label="Why it still needs L2"
              value={override}
              onChange={e => setOverride(e.target.value)}
              rows={3}
              hint={`At least ${OVERRIDE_MIN_LENGTH} characters. Sending with this note puts the request in front of a reviewer.`}
              error={overrideError}
            />
          </>
        )}

        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Dialog>
  )
}
