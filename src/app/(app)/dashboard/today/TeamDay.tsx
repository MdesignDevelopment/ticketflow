'use client'

import NextLink from 'next/link'
import { Alert, BarChart, List, ListItem, StatusPill, Stat } from '@mdesign-solutions/ui'
import AppLink from '@/components/ui/AppLink'
import LinkButton from '@/components/ui/LinkButton'
import { onHoldReasonLabel } from '@/lib/on-hold-reasons'
import { CountLink, HowCounted } from '@/app/(app)/tickets/daily/DailyOpsTab'
import type { DailyOpsData } from '@/app/(app)/tickets/daily/types'
import type { ReportFigures } from '@/lib/report-figures.server'
import StatLink from './StatLink'
import type { JiraGapTicket } from './getL2JiraGaps'
import type { HelpRequest } from './getHelpRequests'

export interface TeamDayData {
  viewerId: string
  daily: DailyOpsData | null
  /** This week so far vs the same weekdays last week; null when it failed to load. */
  figures: ReportFigures | null
  jira: { missing: JiraGapTicket[]; linkedIds: string[] } | null
  /** Open tickets whose owner asked for help; null when it failed to load. */
  help: HelpRequest[] | null
  /** "Mon–Wed": the weekdays compared. */
  weekdaysLabel: string
}

const MAX_IDS = 300
const idsHref = (ids: string[]) => `/tickets?ids=${ids.map(encodeURIComponent).join(',')}`
const plural = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`
const OPEN_FILTER = '/tickets?status=NOT_YET_STARTED,IN_PROGRESS,ON_HOLD,ESCALATED_TO_L2,REOPENED&engineerFilter=all'

/**
 * Today for the team lead: how the team's day is going. Four questions in decision order (promise → pace → blockers →
 * balance). No ticket lists (those are in Daily operations): every count links to its tickets in the ticket list.
 */
export default function TeamDay({ data }: { data: TeamDayData }) {
  return (
    <div className="tf-teamday">
      {data.daily ? <Promise daily={data.daily} viewerId={data.viewerId} /> : <SectionError what="Today's figures" />}
      {data.figures ? <Pace figures={data.figures} weekdays={data.weekdaysLabel} /> : <SectionError what="Weekly figures" />}
      <div className="tf-teamday__pair">
        {data.daily && <Load daily={data.daily} />}
        {data.daily && <Waiting daily={data.daily} jira={data.jira} help={data.help} />}
      </div>
    </div>
  )
}

function SectionError({ what }: { what: string }) {
  return <Alert tone="danger" title={`${what} could not be loaded`}>Reload the page to try again. The other sections still work.</Alert>
}

// ─── 1. Service promise ─────────────────────────────────────────────────────────────────────────────────

function Promise({ daily, viewerId }: { daily: DailyOpsData; viewerId: string }) {
  const s = daily.settings
  const high = daily.aging.buckets[2]
  const worked = daily.aging.total
  const urgent = daily.urgent
  const queue = daily.queue.tickets
  const mine = queue.filter(t => t.ownerId === viewerId)
  const allClear = high.count === 0 && daily.aging.dueTomorrow.count === 0 && urgent.count === 0
  const bd = (n: number) => plural(n, 'business day', 'business days')

  return (
    <section className="tf-teamday__sec" aria-labelledby="team-promise">
      <div className="tf-daily__head">
        <h2 id="team-promise" className="tf-daily__h2">Service promise</h2>
        <HowCounted settings={s} extraRows={[
          ['Late tomorrow', `Tickets being worked on that are exactly ${bd(s.agingEdgeHigh)} old today: they pass the promise on the next business day if nobody moves them.`],
          ['The gold line', `The promise: ${bd(s.agingEdgeHigh)}. Each tile is a ticket being worked on (not started, in progress or reopened), placed by its age.`],
        ]} />
      </div>
      {allClear ? (
        <p className="tf-daily__clearline body-sm">
          <StatusPill tone="success" icon="check">On track</StatusPill>
          <span>{`No ticket over ${bd(s.agingEdgeHigh)}, none turns late tomorrow, no urgent ticket waiting.`}</span>
        </p>
      ) : (
        <div className="tf-teamday__promise">
          <PromiseRuler byDay={daily.aging.byDay} edge={s.agingEdgeHigh} />
          <div className="tf-teamday__stats">
            <CountStat label={`Over ${bd(s.agingEdgeHigh)}`} ids={high.ticketIds} source={`of ${worked} being worked on`} highlight />
            <CountStat label="Late tomorrow" ids={daily.aging.dueTomorrow.ticketIds} source={`Reach ${bd(s.agingEdgeHigh + 1)} tomorrow`} />
            <CountStat label="Urgent not picked up" ids={urgent.tickets.map(t => t.id)}
              source={urgent.count === 0 ? 'None waiting' : urgent.overdueCount === urgent.count ? (urgent.count === 1 ? 'Overdue' : `All ${urgent.count} overdue`) : `${urgent.overdueCount} overdue`} />
          </div>
        </div>
      )}
      <div className="tf-teamday__act">
        <p className="body-ui">
          {queue.length === 0 ? 'Nothing needs action today.' : (
            <>
              <strong className="font-mono">{queue.length}</strong> {queue.length === 1 ? 'ticket needs' : 'tickets need'} action today
              {mine.length > 0 && <> · <CountLink ids={mine.map(t => t.id)} label={`${mine.length} of them are yours, open them in the ticket list`} /> of them {mine.length === 1 ? 'is' : 'are'} yours</>}
            </>
          )}
        </p>
        <LinkButton href="/tickets?view=daily" variant="secondary" iconEnd="arrow-right">Open Daily operations</LinkButton>
      </div>
    </section>
  )
}

/** A Stat whose figure is the number of tickets behind it; the whole tile links to them (zero is a plain tile). */
function CountStat({ label, ids, source, highlight, delta, trend, trendLabel }: {
  label: string; ids: string[]; source?: string; highlight?: boolean; delta?: Parameters<typeof Stat>[0]['delta']
  /** Optional sparkline (e.g. one value per week). */
  trend?: Array<number | null>; trendLabel?: string
}) {
  const stat = { label, value: ids.length, source, highlight: highlight && ids.length > 0, delta, trend, trendLabel }
  if (ids.length === 0 || ids.length > MAX_IDS) return <Stat {...stat} />
  return <StatLink href={idsHref(ids)} ariaLabel={`${label}: ${plural(ids.length, 'ticket', 'tickets')}. Open them in the ticket list`} {...stat} />
}

/**
 * The promise line: one tile per ticket being worked on, stacked by age in business days, the gold line after the
 * promise. Decorative drawing with a visually hidden data table (the Stats beside it carry the links).
 */
function PromiseRuler({ byDay, edge }: { byDay: DailyOpsData['aging']['byDay']; edge: number }) {
  const CAP = 12
  const cols = byDay.slice(0, 7)
  return (
    <figure className="tf-ruler" aria-labelledby="ruler-title" aria-describedby="ruler-desc">
      <figcaption>
        <span id="ruler-title" className="label">Tickets being worked on, by age in business days</span>
        <span id="ruler-desc" className="body-sm text-ink-muted">{`One tile per ticket. The gold line is ${plural(edge, 'business day', 'business days')}.`}</span>
        <span className="tf-ruler__legend body-sm" aria-hidden="true">
          <span><i className="tf-ruler__swatch is-ns" /> Not started</span>
          <span><i className="tf-ruler__swatch is-ip" /> In progress</span>
        </span>
      </figcaption>
      <div className="tf-ruler__plot" aria-hidden="true" style={{ ['--tf-ruler-cols' as string]: cols.length }}>
        <span className="tf-ruler__zone body-sm" style={{ gridColumn: `1 / ${edge + 2}` }}>{`Up to ${plural(edge, 'business day', 'business days')}`}</span>
        <span className="tf-ruler__zone tf-ruler__zone--over body-sm" style={{ gridColumn: `${edge + 2} / -1` }}>Over</span>
        {cols.map(c => {
          const tiles = [...c.notStarted.map(() => 'is-ns'), ...c.inProgress.map(() => 'is-ip')]
          const over = c.day > edge
          return (
            <span key={c.day} className={`tf-ruler__col${over ? ' is-over' : ''}${c.day === edge ? ' is-edge' : ''}`}>
              {tiles.length > CAP && <span className="tf-ruler__more caption">{`+${tiles.length - CAP + 1}`}</span>}
              {tiles.slice(0, tiles.length > CAP ? CAP - 1 : CAP).map((k, i) => <i key={i} className={`tf-ruler__tile ${k}`} />)}
            </span>
          )
        })}
        {cols.map(c => <span key={`l${c.day}`} className="tf-ruler__day caption">{c.day === 6 ? '6+ d' : `${c.day} d`}</span>)}
      </div>
      <table className="sr-only">
        <thead><tr><th scope="col">Age</th><th scope="col">Not started</th><th scope="col">In progress</th></tr></thead>
        <tbody>
          {cols.map(c => (
            <tr key={c.day}><th scope="row">{c.day === 6 ? '6 or more business days' : plural(c.day, 'business day', 'business days')}</th><td>{c.notStarted.length}</td><td>{c.inProgress.length}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

// ─── 2. Weekly throughput ───────────────────────────────────────────────────────────────────────────────

function Pace({ figures, weekdays }: { figures: ReportFigures; weekdays: string }) {
  const cur = figures.current, prev = figures.previous
  const weeks = figures.weeks
  const now = weeks[weeks.length - 1], before = weeks[weeks.length - 2]
  const diff = (a: number, b: number | undefined, more: string, fewer: string) => {
    if (b === undefined) return undefined
    const d = a - b
    if (d === 0) return { value: `Same as ${weekdays} last week`, direction: 'flat' as const, tone: 'neutral' as const }
    return { value: `${Math.abs(d)} ${d > 0 ? more : fewer} than ${weekdays} last week`, direction: d > 0 ? 'up' as const : 'down' as const }
  }
  const received = diff(cur.received.count, prev?.received.count, 'more', 'fewer')
  const solved = diff(cur.solved.count, prev?.solved.count, 'more', 'fewer')
  const backlog = now?.backlog.count ?? null
  const lastFriday = before?.backlog.count ?? null
  const backlogDelta = backlog !== null && lastFriday !== null
    ? (backlog === lastFriday
      ? { value: 'Same as on Friday', direction: 'flat' as const, tone: 'neutral' as const }
      : { value: `${Math.abs(backlog - lastFriday)} ${backlog > lastFriday ? 'more' : 'fewer'} than on Friday`, direction: backlog > lastFriday ? 'up' as const : 'down' as const, tone: backlog > lastFriday ? 'warning' as const : 'success' as const })
    : undefined
  const trend = weeks.map(w => w.backlog.count)

  return (
    <section className="tf-teamday__sec" aria-labelledby="team-pace">
      <h2 id="team-pace" className="tf-daily__h2">Weekly throughput</h2>
      <div className="tf-teamday__stats3">
        <CountStat label="Received this week" ids={cur.received.ids} delta={received && { ...received, tone: 'neutral' }}
          trend={weeks.map(w => w.received.count)} trendLabel="Received per week, this week so far" />
        <CountStat label="Solved this week" ids={cur.solved.ids}
          delta={solved && { ...solved, tone: solved.direction === 'up' ? 'success' : solved.direction === 'down' ? 'warning' : 'neutral' }}
          trend={weeks.map(w => w.solved.count)} trendLabel="Solved per week, this week so far" />
        {backlog === null ? (
          <Stat label="Open backlog" value="—" source="Needs the status history" />
        ) : (
          <NextLink href={OPEN_FILTER} className="tf-stat-link" aria-label={`Open backlog: ${plural(backlog, 'ticket', 'tickets')}. Open them in the ticket list`}>
            <Stat label="Open backlog" value={backlog} delta={backlogDelta} trend={trend} trendLabel="Open at each Friday cut-off" />
          </NextLink>
        )}
      </div>
      <BarChart
        title="Received and solved, per week"
        description="Tickets received and solved in each Monday-to-Friday week; the last week is so far."
        categories={weeks.map((w, i) => (i === weeks.length - 1 ? 'This week' : shortDay(w.week.monday)))}
        series={[
          { name: 'Received', values: weeks.map(w => w.received.count), colorIndex: 0 },
          { name: 'Solved', values: weeks.map(w => w.solved.count), colorIndex: 1 },
        ]}
        height={240}
        dataToggle
      />
    </section>
  )
}

function shortDay(ymd: string) {
  const d = new Date(`${ymd}T12:00:00Z`)
  return `${d.getUTCDate()} ${d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })}`
}

// ─── 3. Pending work ────────────────────────────────────────────────────────────────────────────────────

function Waiting({ daily, jira, help }: { daily: DailyOpsData; jira: TeamDayData['jira']; help: TeamDayData['help'] }) {
  const s = daily.settings
  const returned = daily.returned.tickets
  const flagged = returned.filter(t => t.flagged).length
  const missing = jira?.missing ?? []
  return (
    <section className="tf-teamday__sec" aria-labelledby="team-waiting">
      <h2 id="team-waiting" className="tf-daily__h2">Pending work</h2>
      <h3 className="tf-teamday__h3">Asking for help <span className="font-mono text-ink-muted">{help?.length ?? '–'}</span></h3>
      {help === null ? (
        <Alert tone="warning" title="Help requests could not be loaded" />
      ) : help.length === 0 ? (
        <p className="body-sm text-ink-muted">Nobody is asking for help.</p>
      ) : (
        <List density="compact" label="Tickets asking for help, by owner">
          {[...help.reduce((m, t) => m.set(t.owner, [...(m.get(t.owner) ?? []), t]), new Map<string, HelpRequest[]>())].map(([owner, list]) => {
            const longest = Math.max(...list.map(t => t.waitingDays))
            return (
            <ListItem key={owner}
              title={<span className="tf-room__name">{owner}</span>}
              description={longest === 0 ? 'Asked today' : `Longest wait ${plural(longest, 'business day', 'business days')}`}
              meta={<CountLink ids={list.map(t => t.id)} label={`${list.length} of ${owner}'s tickets asking for help, open them in the ticket list`} />} />
            )
          })}
        </List>
      )}
      <h3 className="tf-teamday__h3">On hold <span className="font-mono text-ink-muted">{daily.onHold.count}</span></h3>
      {daily.onHold.count === 0 ? (
        <p className="body-sm text-ink-muted">Nothing on hold.</p>
      ) : (
        <List density="compact" label="On hold, by reason">
          {daily.onHold.byReason.map(r => (
            <ListItem key={r.reason}
              title={<span className="tf-room__name">{onHoldReasonLabel(r.reason === 'NOT_SET' ? null : r.reason)}</span>}
              description={`Longest ${plural(r.longestDays, 'business day', 'business days')}`}
              meta={<CountLink ids={r.ticketIds} label={`${r.count} on hold: ${onHoldReasonLabel(r.reason === 'NOT_SET' ? null : r.reason)}, open them in the ticket list`} />} />
          ))}
        </List>
      )}
      <h3 className="tf-teamday__h3">From L2</h3>
      {returned.length === 0 && missing.length === 0 && jira !== null ? (
        <p className="body-sm text-ink-muted">Nothing from L2 needs the team: every return is answered and every escalation has its Jira link.</p>
      ) : (
        <div className="tf-teamday__stats2">
          {returned.length > 0 && (
            <CountStat label="Back from L2, partner not answered" ids={returned.map(t => t.id)}
              source={flagged > 0 ? `${flagged} past ${plural(s.l2ReturnedUnansweredDays, 'business day', 'business days')}` : 'All returned recently'} />
          )}
          {jira === null
            ? <Alert tone="warning" title="Jira links could not be checked" />
            : missing.length > 0 && <CountStat label="At L2 without a Jira link" ids={missing.map(t => t.id)} source="L2 cannot follow these up" />}
        </div>
      )}
    </section>
  )
}

// ─── 4. Team workload ───────────────────────────────────────────────────────────────────────────────────

function Load({ daily }: { daily: DailyOpsData }) {
  const rows = [...daily.workload.rows].sort((a, b) => a.name.localeCompare(b.name))
  const high = rows.filter(r => r.highLoad)
  const avg = daily.workload.teamAverage
  return (
    <section className="tf-teamday__sec" aria-labelledby="team-load">
      <h2 id="team-load" className="tf-daily__h2">Team workload</h2>
      {rows.length === 0 ? (
        <p className="body-sm text-ink-muted">No active engineers. <AppLink href="/admin/users">Manage users</AppLink></p>
      ) : rows.every(r => r.open === 0) ? (
        <p className="body-sm text-ink-muted">No open tickets with the team.</p>
      ) : (
        <>
          <BarChart
            title="Open tickets per engineer"
            description="Open tickets in each engineer's hands, by status. Tickets at L2 don't count. Sorted by name."
            orientation="horizontal"
            stacked
            showValues
            categories={rows.map(r => r.name)}
            series={[
              { name: 'Not started', values: rows.map(r => r.byStatus.NOT_YET_STARTED), colorIndex: 0 },
              { name: 'In progress', values: rows.map(r => r.byStatus.IN_PROGRESS), colorIndex: 1 },
              { name: 'On hold', values: rows.map(r => r.byStatus.ON_HOLD), colorIndex: 2 },
              { name: 'Reopened', values: rows.map(r => r.byStatus.REOPENED), colorIndex: 3 },
            ]}
            height={Math.max(160, rows.length * 40 + 40)}
          />
          <p className="body-sm text-ink-muted tf-daily__caption">
            {`Average ${avg} open.`}{high.length > 0 && ` High load above ${daily.workload.highLoadAbove}: ${high.map(r => r.name).join(', ')}.`}
          </p>
          <p className="body-sm tf-teamday__names">
            <span className="text-ink-muted">Open tickets of:</span>{' '}
            {rows.filter(r => r.open > 0).map((r, i, arr) => (
              <span key={r.id}>
                {r.ticketIds.length <= MAX_IDS ? <AppLink href={idsHref(r.ticketIds)}>{r.name}</AppLink> : r.name}
                {i < arr.length - 1 && <span aria-hidden="true"> · </span>}
              </span>
            ))}
          </p>
        </>
      )}
    </section>
  )
}
