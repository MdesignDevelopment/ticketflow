'use client'

import { useState, useEffect } from 'react'
import { Alert, Button, Tabs, tabPanelProps } from '@mdesign-solutions/ui'
import type { EngineerData, PerfData } from './types'
import { getQuickRange } from './shared'
import GeneralView, { GeneralLoading } from './general/GeneralView'
import { halves, headline } from './general/model'
import type { GeneralData } from './general/types'
import PerformanceView, { PerformanceLoading } from './performance/PerformanceView'
import { headLine as performanceHeadLine } from './performance/findings'
import PartnersView from './partners/PartnersView'
import { headLine as partnersHeadLine } from './partners/findings'
import EscalationsView, { EscalationsHead } from './escalations/EscalationsView'
import EngineersView, { EngineersLoading } from './engineers/EngineersView'
import { headLine } from './engineers/findings'
import QualityView, { QualityHead } from './quality/QualityView'
import ReportHead from './ReportHead'

const TABS = ['General', 'Performance', 'Escalations', 'Escalation quality', 'Partners', 'Engineers']
/** Tabs EXTERN_PLUS does not see: engineer figures and escalation credibility are ADMIN only. */
const ADMIN_ONLY_TABS = ['Escalation quality', 'Engineers']
const TABS_ID = 'internal-dashboard'

interface Props {
  role: string
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function InternalDashboardClient({ role }: Props) {
  const visibleTabs = role === 'ADMIN' ? TABS : TABS.filter(t => !ADMIN_ONLY_TABS.includes(t))
  const [activeTab, setActiveTab] = useState('General')

  // ── Performance tab state ──────────────────────────────────────────────────
  // Fetched here, not in the view: the report head above the tabs needs the weeks too.
  const [fromDate, setFromDate] = useState('')
  const [toDate,   setToDate]   = useState('')
  const [quickFilter, setQuickFilter] = useState('year')
  const [perfAttempt, setPerfAttempt] = useState(0)
  // The answer for one request (period + attempt); an answer for another request counts as still loading.
  const [perfResult,  setPerfResult]  = useState<{ key: string; data: PerfData | null; failed: boolean } | null>(null)
  const perfKey = `${fromDate}|${toDate}|${perfAttempt}`
  const perfData = perfResult?.key === perfKey ? perfResult.data : null
  const perfFailed = perfResult?.key === perfKey && perfResult.failed

  // Initialise dates on client only (avoids SSR / hydration mismatch)
  useEffect(() => {
    const { from, to } = getQuickRange('year')
    setFromDate(from)
    setToDate(to)
  }, [])

  useEffect(() => {
    if (activeTab !== 'Performance' || !fromDate || !toDate) return
    const ctrl = new AbortController()
    const key = `${fromDate}|${toDate}|${perfAttempt}`
    fetch(`/api/admin/performance?from=${fromDate}&to=${toDate}`, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: PerfData) => setPerfResult({ key, data, failed: false }))
      .catch(e => { if ((e as { name?: string })?.name !== 'AbortError') setPerfResult({ key, data: null, failed: true }) })
    return () => ctrl.abort()
  }, [activeTab, fromDate, toDate, perfAttempt])

  function applyQuick(key: string) {
    setQuickFilter(key)
    const { from, to } = getQuickRange(key)
    setFromDate(from)
    setToDate(to)
  }

  // ── Escalations tab state ──────────────────────────────────────────────────
  const [escFrom,    setEscFrom]    = useState('')
  const [escTo,      setEscTo]      = useState('')
  const [escQuick,   setEscQuick]   = useState('year')

  useEffect(() => {
    const { from, to } = getQuickRange('year')
    setEscFrom(from)
    setEscTo(to)
  }, [])

  function applyEscQuick(key: string) {
    setEscQuick(key)
    const { from, to } = getQuickRange(key)
    setEscFrom(from)
    setEscTo(to)
  }

  // ── Escalation quality tab state (ADMIN only) ──────────────────────────────
  // The range is computed in a lazy initialiser, not an effect: the tab is never in the server render
  // (General opens first), so a server/client date difference can't cause a hydration mismatch.
  const [qlyQuick,   setQlyQuick]   = useState('year')
  const [qlyRange,   setQlyRange]   = useState(() => getQuickRange('year'))
  const { from: qlyFrom, to: qlyTo } = qlyRange

  function applyQlyQuick(key: string) {
    setQlyQuick(key)
    setQlyRange(getQuickRange(key))
  }

  // ── Partners tab state ─────────────────────────────────────────────────────
  const [ptnFrom,    setPtnFrom]    = useState('')
  const [ptnTo,      setPtnTo]      = useState('')
  const [ptnQuick,   setPtnQuick]   = useState('all')

  useEffect(() => {
    const { from, to } = getQuickRange('all')
    setPtnFrom(from)
    setPtnTo(to)
  }, [])

  function applyPtnQuick(key: string) {
    setPtnQuick(key)
    const { from, to } = getQuickRange(key)
    setPtnFrom(from)
    setPtnTo(to)
  }

  // ── Engineers tab state ────────────────────────────────────────────────────
  // Fetched here, not in the view: the report head above the tabs needs the figures too.
  const [engFrom,    setEngFrom]    = useState('')
  const [engTo,      setEngTo]      = useState('')
  const [engQuick,   setEngQuick]   = useState('year')
  const [engAttempt, setEngAttempt] = useState(0)
  // The answer for one request (period + attempt); an answer for another request counts as still loading.
  const [engResult,  setEngResult]  = useState<{ key: string; data: EngineerData | null; failed: boolean } | null>(null)
  const engKey = `${engFrom}|${engTo}|${engAttempt}`
  const engData = engResult?.key === engKey ? engResult.data : null
  const engFailed = engResult?.key === engKey && engResult.failed

  useEffect(() => {
    const { from, to } = getQuickRange('year')
    setEngFrom(from)
    setEngTo(to)
  }, [])

  useEffect(() => {
    if (activeTab !== 'Engineers' || !engFrom || !engTo) return
    const ctrl = new AbortController()
    const key = `${engFrom}|${engTo}|${engAttempt}`
    fetch(`/api/admin/engineers?from=${engFrom}&to=${engTo}`, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: EngineerData) => setEngResult({ key, data, failed: false }))
      .catch(e => { if ((e as { name?: string })?.name !== 'AbortError') setEngResult({ key, data: null, failed: true }) })
    return () => ctrl.abort()
  }, [activeTab, engFrom, engTo, engAttempt])

  function applyEngQuick(key: string) {
    setEngQuick(key)
    const { from, to } = getQuickRange(key)
    setEngFrom(from)
    setEngTo(to)
  }

  // ── General tab state ──────────────────────────────────────────────────────
  // Fetched here, not in the view: the headline above the tabs is built from it.
  const [genFrom,    setGenFrom]    = useState('')
  const [genTo,      setGenTo]      = useState('')
  const [genQuick,   setGenQuick]   = useState('year')
  const [genAttempt, setGenAttempt] = useState(0)
  const [genResult,  setGenResult]  = useState<{ key: string; data: GeneralData | null; failed: boolean } | null>(null)
  const genKey = `${genFrom}|${genTo}|${genAttempt}`
  const genData = genResult?.key === genKey ? genResult.data : null
  const genFailed = genResult?.key === genKey && genResult.failed

  useEffect(() => {
    const { from, to } = getQuickRange('year')
    setGenFrom(from)
    setGenTo(to)
  }, [])

  useEffect(() => {
    if (activeTab !== 'General' || !genFrom || !genTo) return
    const ctrl = new AbortController()
    const key = `${genFrom}|${genTo}|${genAttempt}`
    fetch(`/api/admin/general?from=${genFrom}&to=${genTo}`, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: GeneralData) => setGenResult({ key, data, failed: false }))
      .catch(e => { if ((e as { name?: string })?.name !== 'AbortError') setGenResult({ key, data: null, failed: true }) })
    return () => ctrl.abort()
  }, [activeTab, genFrom, genTo, genAttempt])

  function applyGenQuick(key: string) {
    setGenQuick(key)
    const { from, to } = getQuickRange(key)
    setGenFrom(from)
    setGenTo(to)
  }
  const genPeriod = { from: genFrom, to: genTo }


  return (
    <div className="tf-page tf-trends">
      {activeTab === 'General' && (
        <ReportHead title="General" lead line={genData ? headline(genData, halves(genData, genPeriod), genQuick, genPeriod) : ''}
          quick={genQuick} admin={role === 'ADMIN'} onQuick={applyGenQuick} />
      )}
      {activeTab === 'Performance' && (
        <ReportHead title="Performance" line={performanceHeadLine(perfData, quickFilter, { from: fromDate, to: toDate })} quick={quickFilter} admin={role === 'ADMIN'} onQuick={applyQuick} />
      )}
      {activeTab === 'Escalations' && <EscalationsHead quick={escQuick} from={escFrom} to={escTo} admin={role === 'ADMIN'} onQuick={applyEscQuick} />}
      {activeTab === 'Escalation quality' && role === 'ADMIN' && <QualityHead quick={qlyQuick} from={qlyFrom} to={qlyTo} onQuick={applyQlyQuick} />}
      {activeTab === 'Partners' && (
        <ReportHead title="Subcontractors and design partners" line={partnersHeadLine(ptnQuick, { from: ptnFrom, to: ptnTo })} quick={ptnQuick} admin={role === 'ADMIN'} onQuick={applyPtnQuick} />
      )}
      {activeTab === 'Engineers' && (
        <ReportHead title="Engineers" line={headLine(engData, engQuick, { from: engFrom, to: engTo })} quick={engQuick} admin={role === 'ADMIN'} onQuick={applyEngQuick} />
      )}

      <div className="no-print">
        <Tabs
          id={TABS_ID}
          label="Dashboard sections"
          items={visibleTabs.map(t => ({ id: t, label: t }))}
          value={activeTab}
          onChange={setActiveTab}
        />
      </div>

      <div {...tabPanelProps(TABS_ID, activeTab)} className="tf-trends__panel">

        {/* ═══ GENERAL ═══ */}
        {activeTab === 'General' && (
          genFailed ? (
            <Alert tone="danger" title="Could not load the general figures"
              action={<Button variant="secondary" size="sm" onClick={() => setGenAttempt(a => a + 1)}>Try again</Button>}>
              Something went wrong while loading the figures for this period.
            </Alert>
          ) : genData ? (
            <GeneralView key={genKey} data={genData} quick={genQuick} period={genPeriod} admin={role === 'ADMIN'} onTab={setActiveTab} />
          ) : <GeneralLoading />
        )}

        {/* ═══ PERFORMANCE ═══ */}
        {activeTab === 'Performance' && (
          perfFailed ? (
            <Alert tone="danger" title="Could not load the performance figures"
              action={<Button variant="secondary" size="sm" onClick={() => setPerfAttempt(a => a + 1)}>Try again</Button>}>
              Something went wrong while loading the figures for this period.
            </Alert>
          ) : perfData ? (
            <PerformanceView key={`${fromDate}|${toDate}`} data={perfData} quick={quickFilter} period={{ from: fromDate, to: toDate }} admin={role === 'ADMIN'} />
          ) : <PerformanceLoading />
        )}

        {/* ═══ ESCALATIONS ═══ */}
        {activeTab === 'Escalations' && escFrom && escTo && (
          <EscalationsView key={`${escFrom}|${escTo}`} from={escFrom} to={escTo} quick={escQuick} role={role} />
        )}

        {/* ═══ ESCALATION QUALITY (ADMIN only) ═══ */}
        {activeTab === 'Escalation quality' && role === 'ADMIN' && qlyFrom && qlyTo && (
          <QualityView key={`${qlyFrom}|${qlyTo}`} from={qlyFrom} to={qlyTo} quick={qlyQuick} />
        )}

        {/* ═══ PARTNERS ═══ */}
        {activeTab === 'Partners' && ptnFrom && ptnTo && (
          <PartnersView key={`${ptnFrom}|${ptnTo}`} from={ptnFrom} to={ptnTo} role={role} />
        )}

        {/* ═══ ENGINEERS ═══ */}
        {activeTab === 'Engineers' && (
          engFailed ? (
            <Alert tone="danger" title="Could not load the engineer figures"
              action={<Button variant="secondary" size="sm" onClick={() => setEngAttempt(a => a + 1)}>Try again</Button>}>
              Something went wrong while loading the figures for this period.
            </Alert>
          ) : engData ? (
            <EngineersView key={`${engFrom}|${engTo}`} data={engData} period={{ from: engFrom, to: engTo }} />
          ) : <EngineersLoading />
        )}
      </div>
    </div>
  )
}
