'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Card, Dialog, StatusPill, Textarea, useToast } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import { CONTEST_NOTE_MIN } from '@/lib/escalation/decision'
import { requestPill } from './escalation-view'

/** The ticket's latest L2 request as the engineer sees it: state, reviewer's note, solution. Never a score, route or verdict. */
export interface EscalationPanelData {
  requestId: string
  ticketId: string
  state: string
  autoWithdrawn: boolean
  reasonLabel: string
  requesterName: string
  /** "Mon 21 Dec", Brussels. */
  requestedOn: string
  deciderName: string | null
  assigneeName: string | null
  decidedOn: string | null
  decisionNote: string | null
  solution: { id: string; title: string } | null
  contestedOn: string | null
  canWithdraw: boolean
  canContest: boolean
}

const muted = { color: 'var(--ink-muted)', margin: 0 }

export default function EscalationRequestPanel({ data }: { data: EscalationPanelData }) {
  const router = useRouter()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const [contestOpen, setContestOpen] = useState(false)
  const [note, setNote] = useState('')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pending = data.state === 'PENDING'
  const pill = requestPill(data)
  const noteError = checked && note.trim().length < CONTEST_NOTE_MIN ? `Write at least ${CONTEST_NOTE_MIN} characters.` : undefined

  async function withdraw() {
    setBusy(true)
    try {
      const res = await fetch(`/api/tickets/${data.ticketId}/escalation-request`, { method: 'DELETE' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: 'Request not withdrawn', message: d.error ?? 'Try again.' })
        return
      }
      toast({ tone: 'success', title: 'L2 request withdrawn' })
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'Request not withdrawn', message: 'Network error' })
    } finally {
      setBusy(false)
    }
  }

  function closeContest() {
    if (busy) return
    setContestOpen(false); setNote(''); setChecked(false); setError(null)
  }

  async function contest() {
    setChecked(true)
    setError(null)
    if (note.trim().length < CONTEST_NOTE_MIN) return
    setBusy(true)
    try {
      const res = await fetch(`/api/escalation-requests/${data.requestId}/contest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: note.trim() }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setError(d.error ?? 'The decision was not contested. Try again.')
        return
      }
      setContestOpen(false); setNote(''); setChecked(false)
      toast({ tone: 'success', title: 'Decision contested', message: 'An admin looks at it.' })
      router.refresh()
    } catch {
      setError('Network error. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const actions = pending && data.canWithdraw
    ? <Button variant="ghost" size="sm" iconStart="x" loading={busy} onClick={withdraw}>Withdraw request</Button>
    : data.canContest
      ? <Button variant="secondary" size="sm" iconStart="message-square" onClick={() => setContestOpen(true)}>Contest decision</Button>
      : undefined

  return (
    <Card title="L2 request" titleAs="h2" actions={actions}>
      <div className="flex flex-col gap-3 items-start">
        {/* The pending pill sits next to the status pill in the header; the card doesn't repeat it. */}
        {!pending && <StatusPill tone={pill.tone}>{pill.label}</StatusPill>}
        <p className="body-sm" style={muted}>
          {`${data.reasonLabel} · requested by ${data.requesterName} on ${data.requestedOn}`}
          {pending ? '. A reviewer decides whether it goes to L2.' : ''}
        </p>
        {data.decisionNote && (
          <div className="flex flex-col gap-1">
            <p className="label" style={{ margin: 0 }}>
              {`Note from ${data.deciderName ?? 'the reviewer'}${data.decidedOn ? ` · ${data.decidedOn}` : ''}`}
            </p>
            <p className="body-ui" style={{ margin: 0, color: 'var(--ink)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {data.decisionNote}
            </p>
          </div>
        )}
        {data.solution && (
          <p className="body-sm" style={{ margin: 0 }}>
            Solution: <AppLink href="/library?tab=solutions">{data.solution.title}</AppLink>
          </p>
        )}
        {data.contestedOn && <p className="body-sm" style={muted}>{`Contested on ${data.contestedOn}. An admin looks at it.`}</p>}
      </div>

      <Dialog
        open={contestOpen}
        title="Contest this decision?"
        description="Say why the decision is wrong. An admin reviews it. You can contest a decision once."
        onClose={closeContest}
        footer={
          <>
            <Button variant="secondary" onClick={closeContest} disabled={busy}>Cancel</Button>
            <Button variant="primary" iconStart="message-square" loading={busy} onClick={contest}>Contest decision</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Textarea
            label="Why is the decision wrong?"
            value={note}
            onChange={e => setNote(e.target.value)}
            rows={4}
            hint={`At least ${CONTEST_NOTE_MIN} characters.`}
            error={noteError}
            required
          />
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </Card>
  )
}
