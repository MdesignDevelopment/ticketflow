'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Dialog, OverflowMenu, Select, useToast, type MenuEntry } from '@mdesign-solutions/ui'
import NewTicketDialog from '@/components/tickets/NewTicketDialog'
import type { TicketPrefill } from '@/components/tickets/TicketCreateForm'
import { copyText, getEmailText, getL2ReplyText, getReminderText } from '@/components/tickets/confirmationEmail'
import StatusDialog from '../StatusDialog'
import TicketEditForm, { type TicketEditData } from './TicketEditForm'
import EscalationRequestDialog, { type RequestL2Data } from './EscalationRequestDialog'
import type { SituationKind } from './situation'

// ─── Edit dialog, opened from anywhere on the page ───────────────────────────────────────────────

const OpenEdit = createContext<(() => void) | null>(null)
const OpenAssign = createContext<(() => void) | null>(null)
/** Opens the status dialog on On hold · Waiting L2 (from the Request L2 dialog). */
const OpenHold = createContext<(() => void) | null>(null)

/** What the "Assign an engineer" dialog needs. Null when the viewer can't assign (not an admin or the owner). */
export interface AssignData {
  ticketId: string
  ticketNumber: string
  owner: string
  coEngineerIds: string[]
  /** Active engineers who could be assigned (not the owner, not already on it), with their open tickets. */
  /** `away`: on leave or on a project today, so not assignable. */
  candidates: { id: string; name: string; open: number; away: string | null }[]
}

/** Holds the "Edit ticket", "Assign an engineer" and on-hold status dialogs so any button on the page can open them. */
export function TicketEditProvider({ edit, assign, children }: { edit: TicketEditData | null; assign: AssignData | null; children: ReactNode }) {
  const [open, setOpen] = useState<null | 'edit' | 'assign' | 'hold'>(null)
  return (
    <OpenEdit.Provider value={edit ? () => setOpen('edit') : null}>
      <OpenAssign.Provider value={assign ? () => setOpen('assign') : null}>
        <OpenHold.Provider value={edit ? () => setOpen('hold') : null}>
          {children}
          {edit && open === 'edit' && <TicketEditForm {...edit} onClose={() => setOpen(null)} />}
          {assign && open === 'assign' && <AssignEngineerDialog {...assign} onClose={() => setOpen(null)} />}
          {edit && (
            <StatusDialog
              ticket={edit.ticket}
              issueTopics={edit.issueTopics}
              reopenUntil={edit.reopenUntil}
              open={open === 'hold'}
              initialStatus="ON_HOLD"
              initialOnHoldReason="WAITING_L2"
              onClose={() => setOpen(null)}
            />
          )}
        </OpenHold.Provider>
      </OpenAssign.Provider>
    </OpenEdit.Provider>
  )
}

/** Opens "Assign an engineer": the engineer joins as co-engineer, the owner stays. */
export function AssignEngineerButton({ variant = 'secondary' }: { variant?: 'secondary' | 'ghost' }) {
  const openAssign = useContext(OpenAssign)
  if (!openAssign) return null
  return <Button variant={variant} size="sm" iconStart="users" onClick={openAssign}>Assign an engineer</Button>
}

function AssignEngineerDialog({ ticketId, ticketNumber, owner, coEngineerIds, candidates, onClose }: AssignData & { onClose: () => void }) {
  const router = useRouter()
  const { toast } = useToast()
  const [picked, setPicked] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  async function assign() {
    if (!picked) { setError('Choose an engineer.'); return }
    setSaving(true)
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coEngineerIds: [...coEngineerIds, picked] }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: 'Not assigned', message: d.error ?? 'Try again.' })
        return
      }
      const name = candidates.find(c => c.id === picked)?.name ?? 'The engineer'
      toast({ tone: 'success', title: `${name} assigned to ${ticketNumber}`, message: `${owner} stays the owner.` })
      onClose()
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'Not assigned', message: 'Network error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      size="sm"
      title={<>Assign an engineer to <span className="font-mono">{ticketNumber}</span></>}
      description={`They work on it as a co-engineer. ${owner} stays the owner.`}
      onClose={() => { if (!saving) onClose() }}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" iconStart="users" loading={saving} onClick={assign} disabled={candidates.length === 0}>Assign</Button>
        </>
      }
    >
      {candidates.length === 0 ? (
        <p className="body-ui" style={{ margin: 0, color: 'var(--ink-muted)' }}>Every active engineer already works on this ticket.</p>
      ) : (
        <Select
          label="Engineer"
          value={picked}
          onChange={e => { setPicked(e.target.value); setError(undefined) }}
          placeholder="Choose an engineer"
          options={candidates.map(c => ({ value: c.id, label: `${c.name} · ${c.away ?? `${c.open} open`}`, disabled: !!c.away || undefined }))}
          hint="Open tickets they own now, to see who has room."
          error={error}
          required
        />
      )}
    </Dialog>
  )
}

// ─── Help request ────────────────────────────────────────────────────────────────────────────────

/** PATCH/POST helper for the help actions: toasts the outcome, refreshes on success. */
function useTicketCall() {
  const router = useRouter()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  async function call(url: string, init: RequestInit, done: { title: string; message?: string }, failTitle: string) {
    setBusy(true)
    try {
      const res = await fetch(url, init)
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: failTitle, message: d.error ?? 'Try again.' })
        return
      }
      toast({ tone: 'success', ...done })
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: failTitle, message: 'Network error' })
    } finally {
      setBusy(false)
    }
  }
  return { call, busy }
}

const patchHelp = (ticketId: string, helpRequested: boolean): [string, RequestInit] => [
  `/api/tickets/${ticketId}`,
  { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ helpRequested }) },
]

/** Another engineer joins a ticket that asks for help: they become a co-engineer. */
export function JoinTicketButton({ ticketId, ticketNumber }: { ticketId: string; ticketNumber: string }) {
  const { call, busy } = useTicketCall()
  return (
    <Button
      variant="primary"
      size="sm"
      iconStart="users"
      loading={busy}
      onClick={() => call(`/api/tickets/${ticketId}/join`, { method: 'POST' }, { title: `You joined ${ticketNumber}`, message: 'You are now a co-engineer on it.' }, 'Not joined')}
    >
      Join as co-engineer
    </Button>
  )
}

/** The owner or an admin takes the help request back. */
export function WithdrawHelpButton({ ticketId }: { ticketId: string }) {
  const { call, busy } = useTicketCall()
  return (
    <Button variant="secondary" size="sm" loading={busy} onClick={() => call(...patchHelp(ticketId, false), { title: 'Help request withdrawn' }, 'Not withdrawn')}>
      Withdraw the request
    </Button>
  )
}

// ─── Header actions ──────────────────────────────────────────────────────────────────────────────

export interface HeaderActionsProps {
  ticketId: string
  ticketNumber: string
  kind: SituationKind
  /** ADMIN or ENGINEER. */
  canEdit: boolean
  isAdmin: boolean
  /** A first reply (confirmation) is recorded. */
  confirmed: boolean
  partner: string
  solution: string | null
  jiraUrl: string | null
  followUp: TicketPrefill
  /** Admin or owner: may ask the team for help. */
  canAskForHelp: boolean
  /** The ticket already asks for help. */
  helpRequested: boolean
  /** The viewer is a co-engineer of this open ticket and may withdraw from it. */
  canWithdraw: boolean
  /** The owner's name. */
  owner: string
  /** Owner or co-engineer of an open ticket with no pending L2 request: may request L2. */
  requestL2: RequestL2Data | null
}

type Busy = null | 'confirm' | 'remind' | 'reopen' | 'help' | 'withdraw'

/**
 * The ⋯ menu, Edit and the one action that moves this ticket on, which depends on where it stands:
 * new → confirm, waiting → remind, back from L2 → reply, at L2 → ask L2, solved → reopen, closed → follow-up.
 */
export function TicketHeaderActions(p: HeaderActionsProps) {
  const router = useRouter()
  const { toast } = useToast()
  const openEdit = useContext(OpenEdit)
  const openHold = useContext(OpenHold)
  const [busy, setBusy] = useState<Busy>(null)
  const [dialog, setDialog] = useState<null | 'archive' | 'reopen' | 'followUp' | 'withdraw' | 'requestL2'>(null)
  const [archiving, setArchiving] = useState(false)

  const open = !['solved', 'closed'].includes(p.kind)
  // A closed ticket is read-only; admins can still correct it from the ⋯ menu.
  const showEdit = p.canEdit && open && !!openEdit
  const editInMenu = !!openEdit && ((p.canEdit && p.kind === 'solved') || (p.isAdmin && p.kind === 'closed'))

  async function post(path: string, what: Busy, body?: object, method = 'POST'): Promise<boolean> {
    setBusy(what)
    try {
      const res = await fetch(path ? `/api/tickets/${p.ticketId}/${path}` : `/api/tickets/${p.ticketId}`, {
        method,
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: 'Not recorded', message: d.error ?? 'Try again.' })
        return false
      }
      return true
    } catch {
      toast({ tone: 'danger', title: 'Not recorded', message: 'Network error' })
      return false
    } finally {
      setBusy(null)
    }
  }

  async function markConfirmation() {
    if (await post('first-reply', 'confirm')) {
      toast({ tone: 'success', title: 'Confirmation recorded' })
      router.refresh()
    }
  }

  async function copyConfirmation() {
    await copyText(getEmailText(p.ticketNumber))
    toast({ tone: 'success', title: 'Email copied', message: 'Paste it into your reply to the partner.' })
  }

  async function sendReminder() {
    await copyText(getReminderText(p.ticketNumber))
    if (await post('reminder', 'remind')) {
      toast({ tone: 'success', title: 'Reminder copied and recorded', message: `Paste it into your mail to ${p.partner}.` })
      router.refresh()
    }
  }

  async function replyToPartner() {
    await copyText(getL2ReplyText(p.ticketNumber, p.solution))
    toast({ tone: 'success', title: 'Reply copied', message: `Paste it into your mail to ${p.partner}, then update the status.` })
  }

  async function askForHelp() {
    if (await post('', 'help', { helpRequested: true }, 'PATCH')) {
      toast({ tone: 'success', title: 'Help requested', message: 'Other engineers see it and can join as co-engineers. You stay the owner.' })
      router.refresh()
    }
  }

  async function withdraw() {
    if (await post('join', 'withdraw', undefined, 'DELETE')) {
      setDialog(null)
      toast({ tone: 'success', title: `You withdrew from ${p.ticketNumber}`, message: `${p.owner} keeps the ticket.` })
      router.refresh()
    }
  }

  async function copyLink() {
    await copyText(window.location.href)
    toast({ tone: 'success', title: 'Link copied' })
  }

  async function reopen() {
    setBusy('reopen')
    try {
      const res = await fetch(`/api/tickets/${p.ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'REOPENED' }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast({ tone: 'danger', title: 'Ticket not reopened', message: d.error ?? 'Try again.' })
        return
      }
      setDialog(null)
      toast({ tone: 'success', title: 'Ticket reopened', message: `${p.ticketNumber} is back in the queue.` })
      router.refresh()
    } catch {
      toast({ tone: 'danger', title: 'Ticket not reopened', message: 'Network error' })
    } finally {
      setBusy(null)
    }
  }

  async function archive() {
    setArchiving(true)
    const res = await fetch(`/api/tickets/${p.ticketId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archivedAt: new Date().toISOString() }),
    }).catch(() => null)
    if (res?.ok) {
      toast({ tone: 'success', title: 'Ticket archived', message: 'You can restore it from the Archive page.' })
      router.push('/tickets')
      return
    }
    const d = res ? await res.json().catch(() => ({})) : {}
    toast({ tone: 'danger', title: 'Ticket not archived', message: d.error ?? 'Failed to archive ticket' })
    setArchiving(false)
  }

  // The one primary action, if this situation has one.
  let primary: ReactNode = null
  if (p.canEdit) {
    if (p.kind === 'new' && !p.confirmed) {
      primary = <Button variant="primary" iconStart="send" loading={busy === 'confirm'} onClick={markConfirmation}>Mark confirmation sent</Button>
    } else if (p.kind === 'waitingPartner') {
      primary = <Button variant="primary" iconStart="send" loading={busy === 'remind'} onClick={sendReminder}>Send reminder</Button>
    } else if (p.kind === 'backFromL2') {
      primary = <Button variant="primary" iconStart="send" onClick={replyToPartner}>{`Reply to ${p.partner}`}</Button>
    } else if (p.kind === 'atL2' && p.jiraUrl) {
      primary = <Button variant="primary" iconStart="send" href={p.jiraUrl} target="_blank" rel="noopener noreferrer">Ask L2 for an update</Button>
    }
  }

  const menu: MenuEntry[] = [{ id: 'link', label: 'Copy link to this ticket', icon: 'link', onSelect: copyLink }]
  if (p.canEdit && open) {
    menu.push({ id: 'email', label: 'Copy confirmation email', icon: 'copy', onSelect: copyConfirmation })
    if (!p.confirmed && !(p.kind === 'new')) {
      menu.push({ id: 'confirm', label: 'Mark confirmation sent', icon: 'send', onSelect: markConfirmation })
    }
  }
  if (p.canAskForHelp && open && !p.helpRequested) {
    menu.push({ id: 'help', label: 'Ask for help', icon: 'life-buoy', onSelect: askForHelp })
  }
  if (p.canWithdraw) {
    menu.push({ id: 'withdraw', label: 'Withdraw from this ticket', icon: 'log-out', onSelect: () => setDialog('withdraw') })
  }
  if (editInMenu) menu.push({ id: 'edit', label: 'Edit ticket', icon: 'pencil', onSelect: () => openEdit?.() })
  if (p.canEdit && (p.kind !== 'closed' || p.isAdmin)) {
    menu.push({ type: 'separator' }, { id: 'archive', label: 'Archive ticket', icon: 'box', danger: true, onSelect: () => setDialog('archive') })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <OverflowMenu kind="meatball" variant="secondary" size="md" label={`More actions for ${p.ticketNumber}`} placement="bottom-end" items={menu} />
      {p.requestL2 && (
        <Button variant="secondary" iconStart="arrow-up-right" onClick={() => setDialog('requestL2')}>Request L2</Button>
      )}
      {showEdit && (
        <Button variant={primary ? 'secondary' : 'primary'} iconStart="pencil" onClick={() => openEdit?.()}>Edit</Button>
      )}
      {p.canEdit && p.kind === 'solved' && (
        <Button variant="secondary" iconStart="refresh-cw" onClick={() => setDialog('reopen')}>Reopen</Button>
      )}
      {p.canEdit && p.kind === 'closed' && (
        <Button variant="secondary" iconStart="copy" onClick={() => setDialog('followUp')}>Open a follow-up ticket</Button>
      )}
      {primary}

      <Dialog
        open={dialog === 'reopen'}
        size="sm"
        title="Reopen this ticket?"
        description={`Use this when ${p.partner} says the issue persists. The status goes to Reopened and the promise starts again from today.`}
        onClose={() => { if (busy !== 'reopen') setDialog(null) }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy === 'reopen'}>Cancel</Button>
            <Button variant="primary" iconStart="refresh-cw" loading={busy === 'reopen'} onClick={reopen}>Reopen ticket</Button>
          </>
        }
      />

      <Dialog
        open={dialog === 'withdraw'}
        size="sm"
        title="Withdraw from this ticket?"
        description={`You will no longer be listed as a co-engineer. ${p.owner} stays the owner. Your earlier changes stay in the history.`}
        onClose={() => { if (busy !== 'withdraw') setDialog(null) }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy === 'withdraw'}>Cancel</Button>
            <Button variant="primary" iconStart="log-out" loading={busy === 'withdraw'} onClick={withdraw}>Withdraw</Button>
          </>
        }
      />

      <Dialog
        open={dialog === 'archive'}
        size="sm"
        title="Archive this ticket?"
        description="The ticket will be moved to the archive and removed from the active list. You can restore it at any time from the Archive page."
        onClose={() => { if (!archiving) setDialog(null) }}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={archiving}>Cancel</Button>
            <Button variant="danger" iconStart="box" onClick={archive} loading={archiving}>Archive ticket</Button>
          </>
        }
      />

      {p.requestL2 && (
        <EscalationRequestDialog
          data={p.requestL2}
          open={dialog === 'requestL2'}
          onClose={() => setDialog(null)}
          onHold={openHold}
        />
      )}

      <NewTicketDialog
        open={dialog === 'followUp'}
        onClose={() => setDialog(null)}
        initial={p.followUp}
        title={`Follow-up of ${p.ticketNumber}`}
      />
    </div>
  )
}
