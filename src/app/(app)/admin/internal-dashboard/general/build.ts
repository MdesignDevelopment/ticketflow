/**
 * Builds the General tab's data from ticket rows. Pure (no I/O), unit-tested; the loader is getGeneralData.ts.
 * Days are Brussels calendar days; business days skip weekends and Belgian public holidays.
 */
import { brusselsYmd } from '@/lib/time-frames'
import { businessDaysSince } from '@/lib/business-days'
import { isBusinessDay } from '@/lib/be-calendar'
import { RULES } from '@/lib/dashboard-rules'
import type { GeneralData, MonthFlow, Party, PartyMonth, SubcoEscalations } from './types'

export interface GeneralRow {
  start: Date
  end: Date | null
  status: string
  canUserSolve: string | null
  documentationStatus: string | null
  subcontractor: string | null
  designPartner: string | null
  isOutlier: boolean
}

/** Left out of partner figures, as on the Partners tab. */
const IGNORED_PARTIES = new Set(['WYRE ( OSC UPDATE )'])

const RESOLVED = new Set(['DONE', 'DONE_BY_L2'])
const ESCALATED = new Set(['ESCALATED_TO_L2', 'DONE_BY_L2'])

/** yyyy-mm months from `first` to `last`, inclusive. */
export function monthsBetween(first: string, last: string): string[] {
  const out: string[] = []
  let y = Number(first.slice(0, 4))
  let m = Number(first.slice(5, 7))
  const end = Number(last.slice(0, 4)) * 12 + Number(last.slice(5, 7))
  while (y * 12 + m <= end) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

export function monthEnd(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

/** Belgian business days in the inclusive yyyy-mm-dd range. */
export function businessDaysIn(from: string, to: string): number {
  let n = 0
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    if (isBusinessDay(d.toISOString().slice(0, 10))) n++
  }
  return n
}

/** Spelling-insensitive key: trimmed, single spaces, upper case. */
const nameKey = (raw: string) => raw.trim().replace(/\s+/g, ' ').toUpperCase()
const isUnknown = (raw: string | null) => !raw || ['', 'UNKNOWN', '(BLANK)'].includes(nameKey(raw))

/** `promiseDays`: the first-reply promise from Settings. */
export function buildGeneralData(rows: GeneralRow[], period: { from: string; to: string }, today: string, promiseDays: number = RULES.promiseDays): GeneralData {
  const tickets = rows.map(r => {
    const startDay = brusselsYmd(r.start)
    const resolved = RESOLVED.has(r.status)
    const endDay = resolved && r.end ? brusselsYmd(r.end) : null
    return {
      ...r,
      startDay,
      startMonth: startDay.slice(0, 7),
      resolved,
      endDay,
      endMonth: endDay?.slice(0, 7) ?? null,
      escalated: ESCALATED.has(r.status),
      days: resolved && r.end && !r.isOutlier ? businessDaysSince(r.start, r.end) : null,
      avoidable: (r.canUserSolve === 'YES' || r.canUserSolve === 'PARTIALLY') && r.documentationStatus === 'ALREADY_EXISTS',
    }
  })

  /** Open at the end of `day`: started by then and not resolved by then (resolved without a date counts as closed). */
  const openAt = (day: string) =>
    tickets.filter(t => t.startDay <= day && (!t.resolved || (t.endDay !== null && t.endDay > day))).length

  const thisMonth = today.slice(0, 7)
  const first = tickets.reduce((min, t) => (t.startMonth < min ? t.startMonth : min), thisMonth)
  const months: MonthFlow[] = monthsBetween(first, thisMonth).map(month => {
    const partial = month === thisMonth
    const end = partial ? today : monthEnd(month)
    const resolvedIn = tickets.filter(t => t.endMonth === month)
    const timed = resolvedIn.filter(t => t.days !== null)
    const received = tickets.filter(t => t.startMonth === month)
    return {
      month,
      partial,
      businessDays: businessDaysIn(`${month}-01`, monthEnd(month)),
      businessDaysElapsed: businessDaysIn(`${month}-01`, end),
      received: received.length,
      resolved: resolvedIn.length,
      resolvedL2: resolvedIn.filter(t => t.status === 'DONE_BY_L2').length,
      escalated: received.filter(t => t.escalated).length,
      timed: timed.length,
      withinPromise: timed.filter(t => (t.days as number) <= promiseDays).length,
      avoidable: received.filter(t => t.avoidable).length,
      backlogEnd: openAt(end),
    }
  })

  // Where the period's tickets are now.
  const inPeriod = tickets.filter(t => t.startDay >= period.from && t.startDay <= period.to)
  const sentL2 = inPeriod.filter(t => t.escalated).length
  const solvedL2 = inPeriod.filter(t => t.status === 'DONE_BY_L2').length
  const solvedL1 = inPeriod.filter(t => t.status === 'DONE').length
  const flow = {
    received: inPeriod.length,
    solvedL1,
    sentL2,
    solvedL2,
    waitingL2: sentL2 - solvedL2,
    openL1: inPeriod.length - solvedL1 - sentL2,
  }

  // Subcontractors over the last six complete months (the forecast's escalation scenario).
  const complete = months.filter(m => !m.partial).slice(-6).map(m => m.month)
  const groups = new Map<string, { spellings: Map<string, number>; total: number; escalated: number }>()
  for (const t of tickets) {
    if (!complete.includes(t.startMonth) || isUnknown(t.subcontractor)) continue
    const key = nameKey(t.subcontractor as string)
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { spellings: new Map(), total: 0, escalated: 0 }))
    g.spellings.set(t.subcontractor!.trim(), (g.spellings.get(t.subcontractor!.trim()) ?? 0) + 1)
    g.total++
    if (t.escalated) g.escalated++
  }
  const subcos: SubcoEscalations[] = [...groups.values()]
    .map(g => ({ name: [...g.spellings].sort((a, b) => b[1] - a[1])[0][0], total: g.total, escalated: g.escalated }))
    .sort((a, b) => b.escalated - a.escalated || b.total - a.total)

  // Every known subcontractor and design partner, by month.
  type Acc = { kind: Party['kind']; spellings: Map<string, number>; months: Map<string, PartyMonth>; openNow: number; waitingL2: number }
  const parties = new Map<string, Acc>()
  const monthOf = (a: Acc, month: string) => {
    let m = a.months.get(month)
    if (!m) a.months.set(month, (m = { month, received: 0, escalated: 0, timed: 0, withinPromise: 0 }))
    return m
  }
  for (const t of tickets) {
    for (const [kind, raw] of [['subcontractor', t.subcontractor], ['partner', t.designPartner]] as const) {
      if (isUnknown(raw) || IGNORED_PARTIES.has(nameKey(raw as string))) continue
      const key = `${kind}|${nameKey(raw as string)}`
      let a = parties.get(key)
      if (!a) parties.set(key, (a = { kind, spellings: new Map(), months: new Map(), openNow: 0, waitingL2: 0 }))
      const spelling = (raw as string).trim()
      a.spellings.set(spelling, (a.spellings.get(spelling) ?? 0) + 1)
      const rec = monthOf(a, t.startMonth)
      rec.received++
      if (t.escalated) rec.escalated++
      if (t.endMonth && t.days !== null) {
        const res = monthOf(a, t.endMonth)
        res.timed++
        if (t.days <= promiseDays) res.withinPromise++
      }
      if (!t.resolved) a.openNow++
      if (t.status === 'ESCALATED_TO_L2') a.waitingL2++
    }
  }
  const partyList: Party[] = [...parties.values()].map(a => {
    const spellings = [...a.spellings].sort((x, y) => y[1] - x[1]).map(([s]) => s)
    return {
      kind: a.kind, name: spellings[0], variants: spellings,
      months: [...a.months.values()].sort((x, y) => x.month.localeCompare(y.month)),
      openNow: a.openNow, waitingL2: a.waitingL2,
    }
  })

  return { today, promiseDays, months, flow, backlogNow: openAt(today), subcos, parties: partyList }
}
