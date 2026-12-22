import { Alert } from '@mdesign-solutions/ui'
import { formatFullDate } from '@/lib/business-days'
import { auth } from '@/lib/auth'
import PageHeader from '@/components/ui/PageHeader'
import HeaderActions from './HeaderActions'
import DashboardViewBar from './DashboardViewBar'
import RefreshStatus from './RefreshStatus'
import MyDay from './today/MyDay'
import TeamDay from './today/TeamDay'
import { getL2JiraGaps } from './today/getL2JiraGaps'
import { getCoEngineerTickets, getHelpRequests } from './today/getHelpRequests'
import { getDailyOpsData } from '../tickets/daily/getDailyOpsData'
import { getReportFigures } from '@/lib/report-figures.server'
import { brusselsYmd } from '@/lib/time-frames'
import TrendsView from './trends/TrendsView'
import { DEFAULT_TREND_PERIOD, isTrendPeriod } from '@/lib/trend-periods'
import { getTrendsData } from './trends/getTrendsData'
import TrendsHead from './trends/TrendsHead'
import { periodLine } from './trends/findings'

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ view?: string; period?: string }> }) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  const analyticsOnly = role === 'EXTERN' || role === 'EXTERN_PLUS'
  const { view, period: periodParam } = await searchParams
  const period = isTrendPeriod(periodParam) ? periodParam : DEFAULT_TREND_PERIOD

  const active = view === 'trends' ? 'trends' : 'today'

  // Trends: extern users see only this view (no tabs); everyone else reaches it from the Trends tab.
  if (analyticsOnly || active === 'trends') {
    const trends = await getTrendsData(period)
    const withView = !analyticsOnly
    const body = <TrendsView data={trends} role={role ?? ''} />
    return (
      <div className="tf-page tf-trends">
        <TrendsHead period={trends.period.period} periodLine={periodLine(trends)} withView={withView} />
        {withView
          ? <DashboardViewBar active="trends" panelClassName="tf-trends__panel">{body}</DashboardViewBar>
          : <div className="tf-trends__panel">{body}</div>}
      </div>
    )
  }

  // Today: engineers get "My day" (their own tickets); the team lead gets "Team day" (the team's numbers and charts).
  const scope = role === 'ENGINEER' ? 'mine' : 'team'
  const viewerId = (session?.user as { id: string } | undefined)?.id ?? ''
  const now = new Date()
  const generatedAt = now.toISOString()
  const value = <T,>(r: PromiseSettledResult<T>): T | null => {
    if (r.status === 'fulfilled') return r.value
    console.error('Today section failed to load', r.reason)
    return null
  }

  let body: React.ReactNode
  if (scope === 'mine') {
    const [daily, jira, help, helping] = await Promise.allSettled([
      getDailyOpsData(now, { ownerId: viewerId }), getL2JiraGaps({ ownerId: viewerId }), getHelpRequests(now, { forUserId: viewerId }),
      getCoEngineerTickets(viewerId),
    ])
    const d = value(daily)
    body = d
      ? <MyDay data={{ daily: d, jira: value(jira), help: value(help), helping: value(helping) }} />
      : <Alert tone="danger" title="Your list could not be loaded">Reload the page. Your tickets are also in Tickets.</Alert>
  } else {
    const { current, previous, weekdaysLabel } = thisWeekSoFar(now)
    const [daily, figures, jira, help] = await Promise.allSettled([
      getDailyOpsData(now), getReportFigures({ current, previous }, now), getL2JiraGaps({}), getHelpRequests(now),
    ])
    body = <TeamDay data={{ viewerId, daily: value(daily), figures: value(figures), jira: value(jira), help: value(help), weekdaysLabel }} />
  }

  return (
    <div className="tf-page">
      <PageHeader
        eyebrow="LLD support"
        title="Today"
        description={<RefreshStatus date={`${scope === 'mine' ? 'Your tickets' : 'The team'} · ${formatFullDate(now)}`} generatedAt={generatedAt} />}
      />
      <DashboardViewBar active="today" actions={<HeaderActions view="today" scope={scope} />}>
        {body}
      </DashboardViewBar>
    </div>
  )
}

/** This week so far (Monday → today, Brussels) and the same weekdays last week, with their label ("Mon–Wed"). */
function thisWeekSoFar(now: Date) {
  const today = brusselsYmd(now)
  const d = new Date(`${today}T12:00:00Z`)
  const dow = (d.getUTCDay() + 6) % 7 // Monday = 0
  const shift = (n: number) => new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10)
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const end = Math.min(dow, 4) // weekends compare Mon–Fri
  return {
    current: { from: shift(-dow), to: today },
    previous: { from: shift(-dow - 7), to: shift(-dow - 7 + end) },
    weekdaysLabel: end === 0 ? 'Monday' : `${names[0]}–${names[end]}`,
  }
}
