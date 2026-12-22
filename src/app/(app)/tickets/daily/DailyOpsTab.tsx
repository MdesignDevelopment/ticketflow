'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { EmptyState, Icon, IconButton, List, ListItem, Popover, Spinner, StatusPill } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import { TICKET_STATUS } from '@/components/ui/TicketPills'
import { formatNumericDate, formatTime } from '@/lib/business-days'
import ReminderSentButton from './ReminderSentButton'
import { applyPendingFocus } from './focusAfterRefresh'
import { ageText, buildBands, clearPhrases, type Band } from './bands'
import type { AgingBucket, ClosingSection, DailyOpsData, DailyOpsSettings, QueueTicket, WorkloadSection } from './types'

/**
 * Daily operations: what needs action today, and who has room. One triage queue (each ticket once, in the band of
 * its most severe reason; the band header says why), "Who has room" and "Closing for good tonight".
 * No drawers and no repeated counts: rows link to their ticket; a count links to /tickets?ids=… only when the
 * tickets behind it are not already listed on the page.
 */
export default function DailyOpsTab({ data }: { data: DailyOpsData }) {
  const s = data.settings
  const bands = buildBands(data.queue.tickets, s)
  const [low, mid] = data.aging.buckets
  const phrases = clearPhrases({
    notStarted: data.queue.counts.notStarted, urgent: data.queue.counts.urgent, old: data.queue.counts.old,
    reminder: data.queue.counts.reminder, returned: data.queue.counts.returned, closing: data.closing.count,
  }, s)
  // Inside the promise, only what the page doesn't already list: in-progress / reopened tickets (not-started ones are rows).
  const onPage = new Set(data.queue.tickets.map(t => t.id))
  const inside = [low, mid]
    .map(b => ({ ...b, ticketIds: b.ticketIds.filter(id => !onPage.has(id)) }))
    .map(b => ({ ...b, count: b.ticketIds.length }))
    .filter(b => b.count > 0)

  // After an action that removed the focused row (Reminder sent), focus the row that took its place.
  useEffect(() => { applyPendingFocus() }, [data.generatedAt])

  return (
    <div className="tf-daily">
      <section className="tf-daily__queue" aria-labelledby="daily-queue-title">
        <div className="tf-daily__head">
          <h2 id="daily-queue-title" className="tf-daily__h2" tabIndex={-1}>Needs action today</h2>
          <Freshness generatedAt={data.generatedAt} />
          <HowCounted settings={s} />
        </div>

        {(phrases.length > 0 && bands.length > 0) || inside.length > 0 ? (
          <dl className="tf-daily__summary body-sm">
            {phrases.length > 0 && bands.length > 0 && (
              <div>
                <dt><StatusPill tone="success" icon="check">Clear</StatusPill></dt>
                <dd><ul className="tf-daily__clear" role="list">{phrases.map(p => <li key={p}>{p}</li>)}</ul></dd>
              </div>
            )}
            {inside.length > 0 && (
              <div>
                <dt className="text-ink-muted">In progress, inside the promise</dt>
                <dd className="tf-daily__buckets">{inside.map(b => <Bucket key={b.key} b={b} />)}</dd>
              </div>
            )}
          </dl>
        ) : null}

        {bands.length === 0 ? (
          <EmptyState title="Nothing needs action" titleAs="h3" icon="circle-check" pattern={false}>
            {`Checked at ${formatTime(new Date(data.generatedAt))}. Every ticket is started, none is over ${s.agingEdgeHigh} business day${s.agingEdgeHigh === 1 ? '' : 's'}, and no reminder or L2 answer is due.`}
          </EmptyState>
        ) : (
          <div className="tf-daily__bands">
            {bands.map(b => <BandList key={b.key} band={b} settings={s} />)}
          </div>
        )}
      </section>

      <div className="tf-daily__rail">
        <WhoHasRoom workload={data.workload} />
        {data.closing.count > 0 && <ClosingTonight closing={data.closing} />}
      </div>
    </div>
  )
}

/** "5 aged 2–3 business days" — the figure first, linked to tickets that are not rows on this page. */
function Bucket({ b }: { b: AgingBucket }) {
  const label = b.label.replace(/\bdays?$/, m => (m === 'day' ? 'business day' : 'business days'))
  return (
    <span className="tf-daily__bucket">
      <CountLink ids={b.ticketIds} label={`${b.count} in-progress tickets aged ${label}, open in the ticket list`} /> aged {label}
    </span>
  )
}

// ─── Queue ────────────────────────────────────────────────────────────────────────────────────────────────

/** Display options shared with the Today "My day" view (owner hidden, word-sized ruler per row). */
export interface RowOptions { showOwner?: boolean; ruler?: boolean; headingFallback?: string }

export function BandList({ band, settings, options = {} }: { band: Band; settings: DailyOpsSettings; options?: RowOptions }) {
  const headingId = `daily-band-${band.key}`
  const overdue = band.key === 'urgent' && band.pill.label === 'Overdue'
  return (
    <List
      className={`tf-band tf-band--${band.key}${overdue ? ' tf-band--overdue' : ''}`}
      density={band.density}
      header={
        <div className="tf-band__head">
          <span className="tf-band__pill"><StatusPill tone={band.pill.tone} icon={band.pill.icon}>{band.pill.label}</StatusPill></span>
          <h3 id={headingId} className="tf-band__title" tabIndex={-1}>
            {band.title}
            <span className="tf-band__count font-mono">
              <span aria-hidden="true">{band.tickets.length}</span>
              <span className="sr-only">{`, ${band.tickets.length} ticket${band.tickets.length === 1 ? '' : 's'}`}</span>
            </span>
          </h3>
          <p className="tf-band__rule body-sm">{band.rule}</p>
        </div>
      }
    >
      {band.tickets.map((t, i) => (
        <QueueRow
          key={t.id} t={t} band={band} settings={settings} options={options}
          focusTarget={[
            ...(band.tickets[i + 1] ? [`a[href="/tickets/${band.tickets[i + 1].id}"]`] : []),
            ...(band.tickets[i - 1] ? [`a[href="/tickets/${band.tickets[i - 1].id}"]`] : []),
            `#${headingId}`, options.headingFallback ?? '#daily-queue-title',
          ]}
        />
      ))}
    </List>
  )
}

function QueueRow({ t, band, settings, focusTarget, options }: { t: QueueTicket; band: Band; settings: DailyOpsSettings; focusTarget: string[]; options: RowOptions }) {
  const showOwner = options.showOwner ?? true
  const status = TICKET_STATUS[t.status]
  // Extra words only where the band alone doesn't say it.
  let note: string | null = null
  if (band.key === 'urgent' && !t.urgentOverdue && band.pill.label === 'Overdue') note = 'Arrived today'
  if (band.key === 'reminder' && t.reminder) note = t.reminder.lastReminderAt
    ? `Last reminder ${formatNumericDate(new Date(t.reminder.lastReminderAt))}, ${t.reminder.waitingDays} d ago`
    : `No reminder yet, on hold ${t.reminder.waitingDays} d`
  if ((band.key === 'returned' || band.key === 'answerDue') && t.returned) note = `Returned ${t.returned.daysSince} d ago`

  return (
    <ListItem
      href={`/tickets/${t.id}`}
      className="tf-qrow"
      title={
        <span className="tf-qrow__main">
          <span className="tf-qrow__num font-mono">{t.ticketNumber}</span>
          <span className="tf-qrow__what">
            <span className="sr-only">, </span>
            <span className="tf-qrow__partner">{t.partner}</span>
            {t.topic && <span className="tf-qrow__topic" title={t.topic}><span className="sr-only">, </span>{t.topic}</span>}
            {band.key === 'late' && status && <span className="tf-qrow__status"><span className="sr-only">, </span><StatusPill tone={status.tone} icon={status.icon}>{status.label}</StatusPill></span>}
            {note && <span className="tf-qrow__note"><span className="sr-only">, </span>{note}</span>}
          </span>
          {showOwner && (
            <span className="tf-qrow__owner">
              <Icon name="user" size={16} />
              <span className="sr-only">, owner </span>
              <span className="tf-qrow__ownername" title={t.owner || undefined}>{t.owner || 'Unassigned'}</span>
            </span>
          )}
        </span>
      }
      meta={options.ruler ? <span className="tf-agewithruler"><RowRuler age={t.ageDays} edge={settings.agingEdgeHigh} /><AgeMeta t={t} /></span> : <AgeMeta t={t} />}
      actions={band.key === 'reminder'
        ? <ReminderSentButton ticketId={t.id} ticketNumber={t.ticketNumber} reminderAfterDays={settings.reminderAfterDays} focusTarget={focusTarget} />
        : undefined}
    />
  )
}

/**
 * A word-sized ruler: one cell per business day up to twice the promise, the promise line after cell `edge`.
 * Decorative (the age is printed beside it).
 */
export function RowRuler({ age, edge }: { age: number; edge: number }) {
  const cells = Math.max(edge * 2, 6)
  return (
    <span className="tf-rowruler" aria-hidden="true">
      {Array.from({ length: cells }, (_, i) => (
        <span key={i} className={`tf-rowruler__cell${i < age ? (i < edge ? ' is-in' : ' is-over') : ''}${i === edge ? ' is-line' : ''}`} />
      ))}
    </span>
  )
}

export function AgeMeta({ t }: { t: Pick<QueueTicket, 'ageDays' | 'waitingHours'> }) {
  const age = ageText(t)
  const [n, unit] = age.short.split(' ')
  return (
    <span className="tf-age" title={age.full}>
      <span aria-hidden="true"><span className="font-mono">{n}</span><span className="tf-age__unit">{unit}</span></span>
      <span className="sr-only">{`Age: ${age.full}`}</span>
    </span>
  )
}

// ─── Rail ─────────────────────────────────────────────────────────────────────────────────────────────────

const oneDecimal = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

function WhoHasRoom({ workload }: { workload: WorkloadSection }) {
  return (
    <section className="tf-daily__railsec" aria-labelledby="daily-room-title">
      <h2 id="daily-room-title" className="tf-daily__h2">Who has room</h2>
      {workload.rows.length === 0 ? (
        <EmptyState title="No active engineers" titleAs="h3" pattern={false} action={<AppLink href="/admin/users">Manage users</AppLink>}>
          Add or activate an engineer to see who has room.
        </EmptyState>
      ) : (
        <>
          <p className="body-sm text-ink-muted tf-daily__caption">
            <span>Team average {oneDecimal(workload.teamAverage)} open. High load above&nbsp;{oneDecimal(workload.highLoadAbove)}</span>
          </p>
          <List density="compact" label="Open tickets per engineer, fewest first; engineers away today last">
            {workload.rows.map(r => (
              <ListItem
                key={r.id}
                className="tf-room"
                title={
                  <span className="tf-room__name">
                    {r.name}
                    {r.highLoad && <StatusPill tone="warning" icon="triangle-alert">High load</StatusPill>}
                    {r.away && <StatusPill tone="neutral" icon="calendar">{r.away}</StatusPill>}
                    {r.awaySoon && <StatusPill tone="info" icon="clock">{r.awaySoon}</StatusPill>}
                  </span>
                }
                meta={r.open > 0
                  ? <CountLink ids={r.ticketIds} label={`${r.open} open tickets for ${r.name}, open in the ticket list`} />
                  : <span className="font-mono text-ink-muted">0<span className="sr-only"> open tickets</span></span>}
              />
            ))}
          </List>
        </>
      )}
    </section>
  )
}

const CLOSING_SHOWN = 8

function ClosingTonight({ closing }: { closing: ClosingSection }) {
  const shown = closing.tickets.slice(0, CLOSING_SHOWN)
  const rest = closing.tickets.length - shown.length
  return (
    <section className="tf-daily__railsec" aria-labelledby="daily-closing-title">
      <h2 id="daily-closing-title" className="tf-daily__h2">
        Closing for good tonight <span className="font-mono text-ink-muted">{closing.count}</span>
      </h2>
      <p className="body-sm text-ink-muted tf-daily__caption">Their reopen window ends today</p>
      <List label="Tickets closing tonight">
        {shown.map(t => (
          <ListItem
            key={t.id}
            href={`/tickets/${t.id}`}
            title={<span className="tf-closing__title"><span className="font-mono">{t.ticketNumber}</span><span className="sr-only">, </span><span>{t.partner}</span></span>}
            description={t.owner || 'Unassigned'}
          />
        ))}
      </List>
      {rest > 0 && (
        <AppLink href={`/tickets?ids=${closing.tickets.map(t => encodeURIComponent(t.id)).join(',')}`}>
          {`+${rest} more`}
        </AppLink>
      )}
    </section>
  )
}

// ─── Small pieces ─────────────────────────────────────────────────────────────────────────────────────────

/** A count that opens its tickets in the ticket list (no drawer). Zero is plain muted text. */
export function CountLink({ ids, label }: { ids: string[]; label: string }) {
  if (ids.length === 0) return <span className="font-mono text-ink-muted">0</span>
  if (ids.length > 300) return <span className="font-mono">{ids.length}</span>
  return (
    <AppLink href={`/tickets?ids=${ids.map(encodeURIComponent).join(',')}`} aria-label={label} className="tf-countlink">
      {ids.length}
    </AppLink>
  )
}

function relative(from: Date, now: Date): string | null {
  const min = Math.floor((now.getTime() - from.getTime()) / 60000)
  if (min < 1) return null
  if (min < 60) return `${min} min ago`
  return `${Math.floor(min / 60)} h ago`
}

/**
 * "Updated 09:43 · 5 min ago" and the refresh button. The button stays mounted while refreshing (focus is kept);
 * one persistent status region announces "Refreshing" and then the new time.
 */
function Freshness({ generatedAt }: { generatedAt: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [refreshed, setRefreshed] = useState(false)
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    const first = setTimeout(tick, 0)
    const id = setInterval(tick, 30_000)
    return () => { clearTimeout(first); clearInterval(id) }
  }, [generatedAt])
  const at = new Date(generatedAt)
  const rel = now ? relative(at, now) : null
  return (
    <div className="tf-daily__fresh body-sm text-ink-muted">
      <span>
        Updated <time dateTime={generatedAt}>{formatTime(at)}</time>
        {rel && <> · {rel}</>}
      </span>
      {pending && <span aria-hidden="true" className="tf-daily__spin"><Spinner size="sm" label="Refreshing" /></span>}
      <IconButton
        icon="refresh-cw" label="Refresh data" variant="ghost" size="sm"
        aria-disabled={pending || undefined}
        onClick={() => { if (pending) return; setRefreshed(true); start(() => router.refresh()) }}
      />
      <span role="status" className="sr-only">{pending ? 'Refreshing' : refreshed ? `Updated ${formatTime(at)}` : ''}</span>
    </div>
  )
}

/**
 * The one "How this is counted" popover. `variant="mine"` (Today, My day) drops the team rows and the Settings link,
 * and adds the engineer-only rows; `extraRows` lets a page add its own definitions.
 */
export function HowCounted({ settings: s, variant = 'team', extraRows = [] }: {
  settings: DailyOpsSettings; variant?: 'team' | 'mine'; extraRows?: Array<[string, string]>
}) {
  const bd = (n: number) => `${n} business day${n === 1 ? '' : 's'}`
  const rows: Array<[string, string]> = [
    ['One band per ticket', 'Each ticket appears once, in the band of its most pressing reason.'],
    ['Age', 'Business days since the ticket was received. Weekends and Belgian public holidays don\'t count. Under one business day, the age shows in hours.'],
    ['Urgent, not picked up', 'High-urgency tickets that are not started. "Overdue" means the day they arrived has ended.'],
    [`Over ${bd(s.agingEdgeHigh)}`, `Tickets the team is working on (not started, in progress or reopened) received more than ${bd(s.agingEdgeHigh)} ago. On hold and at L2 don't count.`],
    ['Waiting for the partner', `On hold for the partner, with no reminder for ${bd(s.reminderAfterDays)} or more. "Reminder sent" restarts the count.`],
    ['Partner not answered yet', `L2 sent the ticket back and its status hasn't changed since. After ${bd(s.l2ReturnedUnansweredDays)}, the answer is due.`],
    ['In progress, inside the promise', `In-progress or reopened tickets aged ${bd(s.agingEdgeHigh)} or less. They need no action today, so they are not in the bands; the count opens them in the ticket list.`],
    ['Who has room', 'Open tickets per engineer (not started, in progress, on hold, reopened), fewest first. "High load" means more than 150 % of the team average.'],
    ['Closing for good tonight', `Solved tickets whose reopen window (${bd(s.reopenWindowDays)}) ends today. After tonight they can't be reopened.`],
  ]
  const shown = (variant === 'mine' ? rows.filter(([term]) => term !== 'Who has room') : rows).concat(extraRows)
  return (
    <Popover
      title="How this is counted"
      placement="bottom-end"
      trigger={<IconButton icon="info" label="How this is counted" variant="ghost" size="sm" />}
      footer={variant === 'team' ? <AppLink href="/admin/settings">Change thresholds in Settings</AppLink> : undefined}
    >
      <dl className="tf-daily__defs body-sm">
        {shown.map(([term, text]) => (
          <div key={term}><dt>{term}</dt><dd className="text-ink-muted">{text}</dd></div>
        ))}
      </dl>
    </Popover>
  )
}
