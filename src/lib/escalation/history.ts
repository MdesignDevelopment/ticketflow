/** An engineer's credibility month by month (pure). Same engine as the live score: credibilityOf + teamRate. */
import { brusselsEndOfDay, type Ymd } from '@/lib/be-calendar'
import { brusselsYmd } from '@/lib/time-frames'
import { credibilityOf, effectiveVerdict, teamRate, type ScoredRequest } from './credibility'

const MONTH_LABEL = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', month: 'short', year: 'numeric' })

/** Per month end: credibility from the requests created up to then, decayed as of that moment; null when there is not enough data. */
export function credibilityOverTime(
  mine: ScoredRequest[],
  all: ScoredRequest[],
  monthEnds: Date[],
): Array<{ month: string; score: number | null; confidence: number }> {
  return monthEnds.map(end => {
    const asOfEnd = (rs: ScoredRequest[]) => rs.filter(r => r.requestedAt.getTime() <= end.getTime()).map(r => asOf(r, end))
    const c = credibilityOf(asOfEnd(mine), teamRate(asOfEnd(all), end), end)
    return { month: MONTH_LABEL.format(new Date(end.getTime() - 86_400_000)), score: c.band === 'notEnough' ? null : c.score, confidence: c.confidence }
  })
}

/** The last 12 month ends (23:59:59.999 Brussels), oldest first, the last being the current month's. */
export function lastMonthEnds(now: Date): Date[] {
  const [y, m] = brusselsYmd(now).split('-').map(Number)
  const ends: Date[] = []
  for (let i = 11; i >= 0; i--) {
    const last = new Date(Date.UTC(y, m - 1 - i + 1, 0))
    ends.push(brusselsEndOfDay(last.toISOString().slice(0, 10) as Ymd))
  }
  return ends
}

export type ContestState = 'none' | 'open' | 'settledChanged' | 'settledKept'

/** The verdict in force (null when none counts), where it came from, and how a contest stands. */
export function explainRequest(r: ScoredRequest): { verdict: string | null; source: string | null; contest: ContestState } {
  const sorted = [...r.entries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  const latest = sorted[sorted.length - 1]
  const eff = effectiveVerdict(r)
  let contest: ContestState = 'none'
  if (r.contestedAt && r.state !== 'WITHDRAWN') {
    const settledAt = sorted.findIndex(e => e.source === 'CONTEST' && e.createdAt.getTime() >= r.contestedAt!.getTime())
    if (settledAt < 0) contest = 'open'
    else contest = settledAt > 0 && sorted[settledAt].verdict === sorted[settledAt - 1].verdict ? 'settledKept' : 'settledChanged'
  }
  return { verdict: eff && latest ? latest.verdict : null, source: eff && latest ? latest.source : null, contest }
}

/**
 * The request as it stood at `end`: only verdict entries made by then, and a contest raised later is not a contest yet.
 * Limit: WITHDRAWN has no timestamp, so a request withdrawn after `end` still counts as withdrawn in earlier months.
 */
export function asOf(r: ScoredRequest, end: Date): ScoredRequest {
  const t = end.getTime()
  return {
    ...r,
    entries: r.entries.filter(e => e.createdAt.getTime() <= t),
    contestedAt: r.contestedAt && r.contestedAt.getTime() <= t ? r.contestedAt : null,
  }
}
