'use client'

import { useEffect } from 'react'
import NextLink from 'next/link'
import { Badge, Card, EmptyState, List, ListItem, StatusPill } from '@mdesign-solutions/ui'
import { statusLabel } from '@/components/ui/TicketPills'
import AppLink from '@/components/ui/AppLink'
import { formatNumericDate } from '@/lib/business-days'
import { buildBands, clearPhrases, type Band } from '@/app/(app)/tickets/daily/bands'
import { AgeMeta, BandList, CountLink, HowCounted, RowRuler } from '@/app/(app)/tickets/daily/DailyOpsTab'
import { applyPendingFocus } from '@/app/(app)/tickets/daily/focusAfterRefresh'
import type { DailyOpsData, QueueTicket } from '@/app/(app)/tickets/daily/types'
import type { JiraGapTicket } from './getL2JiraGaps'
import type { CoEngineerTicket, HelpRequest } from './getHelpRequests'

export interface MyDayData {
  daily: DailyOpsData
  /** null when the Jira check failed. */
  jira: { missing: JiraGapTicket[]; linkedIds: string[] } | null
  /** Teammates' tickets asking for help that this engineer can join; null when it failed to load. */
  help: HelpRequest[] | null
  /** Open tickets this engineer works on as co-engineer; null when it failed to load. */
  helping: CoEngineerTicket[] | null
}

const FIX_SHOWN = 8
const HELP_SHOWN = 8

/** "Asked today" / "Waiting 3 business days". */
const helpWaitText = (days: number) =>
  days === 0 ? 'Asked today' : `Waiting ${days} business day${days === 1 ? '' : 's'}`

/**
 * Today for an engineer: "what do I do today". The most pressing ticket as "Start here", then the Daily operations bands
 * limited to their own tickets (no owner column), then "Complete the record". Rail: tickets they work on as co-engineer
 * (new assignments marked), teammates asking for help (tickets they can join as co-engineer), their other open tickets (counts) and tickets closing tonight. Each ticket appears once.
 */
export default function MyDay({ data }: { data: MyDayData }) {
  const { daily, jira } = data
  const help = data.help ?? []
  const helping = data.helping ?? []
  const s = daily.settings
  const all = buildBands(daily.queue.tickets, s)
  const total = daily.queue.tickets.length
  const onPage = new Set(daily.queue.tickets.map(t => t.id))

  // "Start here": the first ticket of the most severe band, lifted out of its band.
  const first = all[0]?.tickets[0]
  const bands: Band[] = all
    .map((b, i) => (i === 0 ? { ...b, tickets: b.tickets.slice(1) } : b))
    .filter(b => b.tickets.length > 0)

  // Complete the record: L2 without a Jira link, on hold without a reason (not already in a band).
  const noJira = (jira?.missing ?? []).filter(t => !onPage.has(t.id))
  const noReason = (daily.onHold.byReason.find(r => r.reason === 'NOT_SET')?.tickets ?? []).filter(t => !onPage.has(t.id))
  const fixRows = [
    ...noJira.map(t => ({ ...t, note: 'No Jira link' })),
    ...noReason.map(t => ({ ...t, note: 'On-hold reason not set' })),
  ]
  const fixIds = new Set(fixRows.map(t => t.id))

  // Your other open tickets: open but needing nothing today.
  const [low, mid] = daily.aging.buckets
  const inside = [...low.ticketIds, ...mid.ticketIds].filter(id => !onPage.has(id))
  const holdQuiet = daily.onHold.byReason.flatMap(r => r.ticketIds).filter(id => !onPage.has(id) && !fixIds.has(id))
  const l2Linked = (jira?.linkedIds ?? []).filter(id => !onPage.has(id))
  const others: Array<[string, string[]]> = ([
    ['In progress, inside the promise', inside],
    ['On hold, nothing due', holdQuiet],
    ['At L2, Jira linked', l2Linked],
  ] as Array<[string, string[]]>).filter(([, ids]) => ids.length > 0)

  const phrases = clearPhrases({
    notStarted: daily.queue.counts.notStarted, urgent: daily.queue.counts.urgent, old: daily.queue.counts.old,
    reminder: daily.queue.counts.reminder, returned: daily.queue.counts.returned, closing: daily.closing.count,
  }, s)
  const nothingOpen = total === 0 && fixRows.length === 0 && others.length === 0

  useEffect(() => { applyPendingFocus() }, [daily.generatedAt])

  return (
    <div className="tf-daily">
      <section className="tf-daily__queue" aria-labelledby="myday-title">
        <div className="tf-daily__head">
          <h2 id="myday-title" className="tf-daily__h2" tabIndex={-1}>
            Needs you today{total > 0 && <span className="tf-daily__h2count font-mono"> {total}</span>}
          </h2>
          <HowCounted settings={s} variant="mine" extraRows={[
            ['Start here', 'The most pressing of your tickets: the first one of the first band.'],
            ['Complete the record', 'Your tickets at L2 without a Jira link, and your on-hold tickets without a reason. One-minute fixes so L2 and the team can follow.'],
          ]} />
        </div>

        {total > 0 && phrases.length > 0 && (
          <p className="tf-daily__clearline body-sm">
            <StatusPill tone="success" icon="check">Clear</StatusPill>
            <span className="tf-daily__clear" role="list">{phrases.map(p => <span role="listitem" key={p}>{p}</span>)}</span>
          </p>
        )}

        {nothingOpen ? (
          <EmptyState title="No open tickets" titleAs="h3" icon="circle-check" pattern={false}>
            Tickets assigned to you appear here, most pressing first.
          </EmptyState>
        ) : total === 0 ? (
          <EmptyState title="Nothing needs you today" titleAs="h3" icon="circle-check" pattern={false}>
            {`Your tickets are started, none is over ${s.agingEdgeHigh} business day${s.agingEdgeHigh === 1 ? '' : 's'}, and no reminder or L2 answer is due.`}
          </EmptyState>
        ) : (
          <>
            {first && all[0] && <StartHere t={first} band={all[0]} edge={s.agingEdgeHigh} />}
            {bands.length > 0 && (
              <>
                <h3 className="tf-daily__then">Then</h3>
                <div className="tf-daily__bands">
                  {bands.map(b => (
                    <BandList key={b.key} band={b} settings={s} options={{ showOwner: false, ruler: true, headingFallback: '#myday-title' }} />
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {jira === null && (
          <p className="body-sm text-ink-muted">Missing Jira links could not be checked.</p>
        )}
        {fixRows.length > 0 && (
          <List
            className="tf-band tf-band--fix"
            density="compact"
            header={
              <div className="tf-band__head">
                <span className="tf-band__pill"><StatusPill tone="info" icon="pen-tool">Fix</StatusPill></span>
                <h3 className="tf-band__title">
                  Complete the record
                  <span className="tf-band__count font-mono"><span aria-hidden="true">{fixRows.length}</span><span className="sr-only">{`, ${fixRows.length} tickets`}</span></span>
                </h3>
                <p className="tf-band__rule body-sm">So L2 and the team can follow</p>
              </div>
            }
          >
            {fixRows.slice(0, FIX_SHOWN).map(t => (
              <ListItem
                key={t.id}
                href={`/tickets/${t.id}`}
                className="tf-qrow"
                title={
                  <span className="tf-qrow__main tf-qrow__main--noowner">
                    <span className="tf-qrow__num font-mono">{t.ticketNumber}</span>
                    <span className="tf-qrow__what">
                      <span className="sr-only">, </span>
                      <span className="tf-qrow__partner">{t.partner}</span>
                      {t.topic && <span className="tf-qrow__topic" title={t.topic}><span className="sr-only">, </span>{t.topic}</span>}
                    </span>
                    <span className="tf-qrow__fixnote"><span className="sr-only">, </span>{t.note}</span>
                  </span>
                }
              />
            ))}
          </List>
        )}
        {fixRows.length > FIX_SHOWN && (
          <AppLink href={`/tickets?ids=${fixRows.map(t => encodeURIComponent(t.id)).join(',')}`}>{`+${fixRows.length - FIX_SHOWN} more`}</AppLink>
        )}
      </section>

      {(helping.length > 0 || help.length > 0 || others.length > 0 || daily.closing.count > 0) && (
        <div className="tf-daily__rail">
          {helping.length > 0 && (
            <section className="tf-daily__railsec" aria-labelledby="myday-helping">
              <h2 id="myday-helping" className="tf-daily__h2">
                You work on as co-engineer <span className="font-mono text-ink-muted">{helping.length}</span>
              </h2>
              <p className="body-sm text-ink-muted tf-daily__caption">The owner keeps these tickets; you work on the fix with them.</p>
              <List label="Tickets you work on as co-engineer">
                {helping.slice(0, HELP_SHOWN).map(t => (
                  <ListItem key={t.id} href={`/tickets/${t.id}`}
                    title={<span className="tf-closing__title"><span className="font-mono">{t.ticketNumber}</span><span className="sr-only">, </span><span>{t.partner}</span></span>}
                    description={`${t.owner} owns it · ${statusLabel(t.status)}`}
                    meta={t.isNew ? <Badge variant="accent">New</Badge> : undefined} />
                ))}
              </List>
              {helping.length > HELP_SHOWN && (
                <AppLink href={`/tickets?ids=${helping.map(t => encodeURIComponent(t.id)).join(',')}`}>{`+${helping.length - HELP_SHOWN} more`}</AppLink>
              )}
            </section>
          )}
          {help.length > 0 && (
            <section className="tf-daily__railsec" aria-labelledby="myday-help">
              <h2 id="myday-help" className="tf-daily__h2">
                Teammates asking for help <span className="font-mono text-ink-muted">{help.length}</span>
              </h2>
              <p className="body-sm text-ink-muted tf-daily__caption">Open one to join as a co-engineer. The owner keeps the ticket.</p>
              <List label="Tickets asking for help">
                {help.slice(0, HELP_SHOWN).map(t => (
                  <ListItem key={t.id} href={`/tickets/${t.id}`}
                    title={<span className="tf-closing__title"><span className="font-mono">{t.ticketNumber}</span><span className="sr-only">, </span><span>{t.partner}</span></span>}
                    description={`${t.owner} · ${helpWaitText(t.waitingDays)}`} />
                ))}
              </List>
              {help.length > HELP_SHOWN && (
                <AppLink href={`/tickets?ids=${help.map(t => encodeURIComponent(t.id)).join(',')}`}>{`+${help.length - HELP_SHOWN} more`}</AppLink>
              )}
            </section>
          )}
          {others.length > 0 && (
            <section className="tf-daily__railsec" aria-labelledby="myday-others">
              <h2 id="myday-others" className="tf-daily__h2">Your other open tickets</h2>
              <List density="compact" label="Your other open tickets">
                {others.map(([label, ids]) => (
                  <ListItem key={label} title={<span className="tf-room__name">{label}</span>}
                    meta={<CountLink ids={ids} label={`${ids.length} tickets ${label.toLowerCase()}, open in the ticket list`} />} />
                ))}
              </List>
              <AppLink href="/tickets">All your tickets</AppLink>
            </section>
          )}
          {daily.closing.count > 0 && (
            <section className="tf-daily__railsec" aria-labelledby="myday-closing">
              <h2 id="myday-closing" className="tf-daily__h2">
                Closing for good tonight <span className="font-mono text-ink-muted">{daily.closing.count}</span>
              </h2>
              <p className="body-sm text-ink-muted tf-daily__caption">Their reopen window ends today</p>
              <List label="Tickets closing tonight">
                {daily.closing.tickets.slice(0, 8).map(t => (
                  <ListItem key={t.id} href={`/tickets/${t.id}`}
                    title={<span className="tf-closing__title"><span className="font-mono">{t.ticketNumber}</span><span className="sr-only">, </span><span>{t.partner}</span></span>}
                    description={`Solved ${formatNumericDate(new Date(t.solvedAt))}`} />
                ))}
              </List>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

/** The most pressing ticket, lifted out of its band as one card-sized link. */
function StartHere({ t, band, edge }: { t: QueueTicket; band: Band; edge: number }) {
  const overdue = band.key === 'urgent' && t.urgentOverdue
  return (
    <section aria-labelledby="myday-start">
      <h3 id="myday-start" className="tf-daily__then">Start here</h3>
      <NextLink href={`/tickets/${t.id}`} className="tf-start">
        <Card className={`tf-start__card${overdue ? ' is-overdue' : ''}`}>
          <span className="tf-start__top">
            <StatusPill tone={band.pill.tone} icon={band.pill.icon}>{band.key === 'urgent' ? (overdue ? 'Overdue' : 'Today') : band.pill.label}</StatusPill>
            <span className="tf-start__band label">{band.title}</span>
            <span className="tf-start__age"><RowRuler age={t.ageDays} edge={edge} /><AgeMeta t={t} /></span>
          </span>
          <span className="tf-start__title"><span className="font-mono">{t.ticketNumber}</span> {t.partner}</span>
          <span className="tf-start__desc body-sm">{[t.topic, band.rule].filter(Boolean).join(' · ')}</span>
        </Card>
      </NextLink>
    </section>
  )
}
