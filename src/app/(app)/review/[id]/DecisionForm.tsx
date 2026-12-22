'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Card, Combobox, RadioGroup, Select, TextField, Textarea, useToast } from '@mdesign-solutions/ui'
import type { EscalationVerdict } from '@prisma/client'
import { jiraUrl } from '@/lib/jira-link'
import { APPROVE_JIRA_ERROR, DECISION_NOTE_MIN } from '@/lib/escalation/decision'
import { ALLOWED_VERDICTS, type Action } from '@/lib/escalation/routing'
import { ACTIONS, verdictOptions } from '@/lib/escalation/review-view'

/**
 * decide: a reviewer decides a pending request. verdict: an admin gives the verdict on an approved request nobody
 * reviewed. settle: an admin settles a contest with a new verdict.
 */
export interface DecisionFormProps {
  requestId: string
  ticketNumber: string
  mode: 'decide' | 'verdict' | 'settle'
  /** For "Assign an engineer": active engineers not on the ticket, with the open tickets they own. */
  candidates: { id: string; name: string; open: number; away: string | null }[]
  /** For "Take it over" and "Send back": an optional Library solution. */
  solutions: { id: string; title: string }[]
  /** For "Approve for L2": the Jira link already in the ticket description, to prefill the required link. */
  jiraLink: string | null
}

const isAction = (v: string): v is Action => ACTIONS.some(a => a.value === v)

export default function DecisionForm({ requestId, ticketNumber, mode, candidates, solutions, jiraLink }: DecisionFormProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [action, setAction] = useState<Action | null>(null)
  const [verdict, setVerdict] = useState('')
  const [note, setNote] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [solutionId, setSolutionId] = useState<string | null>(null)
  const [jira, setJira] = useState(jiraLink ?? '')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const deciding = mode === 'decide'
  const settling = mode === 'settle'
  const verdicts = verdictOptions(deciding ? action : null)
  // Same rule as the server: approving to L2 needs a Jira (atlassian.net) link.
  const jiraMissing = action === 'APPROVE' && !jiraUrl(jira)
  const errors = checked
    ? {
        action: deciding && !action ? 'Choose a decision.' : undefined,
        verdict: !verdicts.some(v => v.value === verdict) ? 'Choose a verdict.' : undefined,
        note: note.trim().length < DECISION_NOTE_MIN ? `Write at least ${DECISION_NOTE_MIN} characters.` : undefined,
        assignee: action === 'ASSIGN' && !assigneeId ? 'Choose an engineer to assign.' : undefined,
        jira: jiraMissing ? APPROVE_JIRA_ERROR : undefined,
      }
    : {}
  const submitLabel = deciding ? ACTIONS.find(a => a.value === action)?.submit ?? 'Decide' : settling ? 'Settle contest' : 'Save verdict'

  function chooseAction(v: string) {
    if (!isAction(v)) return
    setAction(v)
    // A verdict that does not fit the new action is cleared, not silently sent.
    if (!(ALLOWED_VERDICTS[v] as readonly string[]).includes(verdict)) setVerdict('')
    setError(null)
  }

  async function submit() {
    setChecked(true)
    setError(null)
    const ok = (!deciding || action) && verdicts.some(v => v.value === verdict) && note.trim().length >= DECISION_NOTE_MIN
      && !(action === 'ASSIGN' && !assigneeId) && !jiraMissing
    if (!ok) return
    setBusy(true)
    try {
      const body = deciding
        ? {
            action, verdict: verdict as EscalationVerdict, note: note.trim(),
            ...(action === 'ASSIGN' ? { assigneeId } : {}),
            ...(action === 'APPROVE' ? { jiraLink: jira.trim() } : {}),
            ...((action === 'SOLVE' || action === 'SEND_BACK') && solutionId ? { solutionId } : {}),
          }
        : { verdict, note: note.trim() }
      const res = await fetch(`/api/escalation-requests/${requestId}/${deciding ? 'decision' : settling ? 'contest' : 'verdict'}`, {
        method: settling ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setError(d.error ?? 'Nothing was saved. Try again.')
        return
      }
      toast({
        tone: 'success',
        title: deciding ? `${ticketNumber}: ${ACTIONS.find(a => a.value === action)!.done}`
          : settling ? `Contest settled for ${ticketNumber}` : `Verdict saved for ${ticketNumber}`,
        message: deciding ? 'The engineer gets your note.' : undefined,
      })
      router.push('/review')
      router.refresh()
    } catch {
      setError('Network error. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title={deciding ? 'Your decision' : settling ? 'Settle the contest' : 'Your verdict'} titleAs="h2">
      <div className="flex flex-col gap-4">
        {deciding && (
          <RadioGroup
            label="What happens to the ticket?"
            options={ACTIONS.map(a => ({ value: a.value, label: a.label, description: a.description }))}
            value={action ?? ''}
            onChange={chooseAction}
            error={errors.action}
          />
        )}
        {action === 'ASSIGN' && (
          <Select
            label="Engineer"
            placeholder="Choose an engineer"
            value={assigneeId}
            onChange={e => setAssigneeId(e.target.value)}
            options={candidates.map(c => ({ value: c.id, label: `${c.name} · ${c.away ?? `${c.open} open`}`, disabled: !!c.away || undefined }))}
            hint={candidates.length === 0 ? 'No other active engineer is free to add.' : 'Added as co-engineer. The owner stays.'}
            error={errors.assignee}
            required
          />
        )}
        {action === 'APPROVE' && (
          <TextField
            label="Jira ticket link"
            type="url"
            inputMode="url"
            value={jira}
            onChange={e => setJira(e.target.value)}
            placeholder="https://…atlassian.net/browse/…"
            hint="Create the Jira ticket for L2 and paste its link."
            error={errors.jira}
            required
          />
        )}
        {(action === 'SOLVE' || action === 'SEND_BACK') && (
          <Combobox
            label="Solution (optional)"
            options={solutions.map(s => ({ value: s.id, label: s.title }))}
            value={solutionId}
            onChange={v => setSolutionId(v)}
            emptyText="No solution matches"
            hint={action === 'SOLVE' ? 'Link the Library solution you used, if there is one.' : 'A Library solution the engineer should try first.'}
          />
        )}
        <Select
          label="Verdict"
          placeholder={deciding && !action ? 'Choose a decision first' : 'Choose a verdict'}
          value={verdict}
          onChange={e => setVerdict(e.target.value)}
          options={verdicts}
          disabled={deciding && !action}
          hint={deciding ? 'Was the request justified? The engineer does not see this word.'
            : settling ? 'The verdict that counts from now on. The engineer does not see this word.' : 'Was the escalation justified?'}
          error={errors.verdict}
          required
        />
        <Textarea
          label={deciding ? 'Note to the engineer' : 'Note'}
          value={note}
          onChange={e => setNote(e.target.value)}
          rows={3}
          hint={deciding ? `At least ${DECISION_NOTE_MIN} characters. The engineer sees it with your decision.` : `At least ${DECISION_NOTE_MIN} characters.`}
          error={errors.note}
          required
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex justify-end">
          <Button variant="primary" loading={busy} onClick={submit}>{submitLabel}</Button>
        </div>
      </div>
    </Card>
  )
}
