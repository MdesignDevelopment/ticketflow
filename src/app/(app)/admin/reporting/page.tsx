import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import PageHeader from '@/components/ui/PageHeader'
import { prisma } from '@/lib/prisma'
import { toSummary } from '@/lib/report-api.server'
import ReportingTabs, { type ReportingTab } from './ReportingTabs'
import NewReportButton from './NewReportButton'
import ReportTemplates from './ReportTemplates'
import ReportsTable from './ReportsTable'
import ArchiveTab from './ArchiveTab'
import SharedReportsTab from './SharedReportsTab'
import ScheduledReportsTab from './ScheduledReportsTab'
import SavedChartsTab from './SavedChartsTab'
import { listSavedCharts } from '@/lib/saved-charts.server'
import { getArchiveFilterOptions, listReportExports } from '@/lib/report-archive.server'

type Param = string | string[] | undefined
const one = (v: Param) => (Array.isArray(v) ? v[0] : v)

const TABS: ReportingTab[] = ['report', 'shared', 'archive', 'scheduled', 'charts']

export default async function AdminReportingPage({ searchParams }: { searchParams: Promise<{ tab?: Param; year?: Param; author?: Param }> }) {
  const session = await auth()
  if ((session?.user as { role?: string } | undefined)?.role !== 'ADMIN') redirect('/dashboard')

  const sp = await searchParams
  const rawTab = sp.tab
  const t = Array.isArray(rawTab) ? rawTab[0] : rawTab
  const tab: ReportingTab = TABS.includes(t as ReportingTab) ? (t as ReportingTab) : 'report'

  const [reportsCount, chartsCount] = await Promise.all([prisma.report.count(), prisma.savedChart.count()])
  const savedCharts = tab === 'charts' ? await listSavedCharts() : []
  const reports = tab === 'report'
    ? (await prisma.report.findMany({ orderBy: { createdAt: 'desc' }, include: { author: { select: { name: true } } } })).map(toSummary)
    : []

  let archive = null
  if (tab === 'archive') {
    const [year, author] = [one(sp.year) ?? '', one(sp.author) ?? '']
    const [list, options] = await Promise.all([
      listReportExports({ year: year || undefined, exportedById: author || undefined }),
      getArchiveFilterOptions(),
    ])
    archive = { ...list, ...options, year, author, currentUserId: (session?.user as { id: string }).id }
  }

  return (
    <div className="tf-page">
      <PageHeader
        eyebrow="Admin"
        title="Reports"
        description="Build reports from live TicketFlow data, add your own text and images, and export them as PDF."
        actions={<NewReportButton />}
      />
      <ReportingTabs active={tab} counts={{ report: reportsCount, charts: chartsCount }}>
        {tab === 'report' && (
          <>
            <ReportTemplates />
            <section className="flex flex-col gap-4">
              <h2 className="heading-sm" style={{ color: 'var(--ink)', margin: 0 }}>My reports</h2>
              <ReportsTable reports={reports} />
            </section>
          </>
        )}
        {tab === 'shared' && <SharedReportsTab />}
        {archive && <ArchiveTab {...archive} />}
        {tab === 'scheduled' && <ScheduledReportsTab />}
        {tab === 'charts' && <SavedChartsTab charts={savedCharts} />}
      </ReportingTabs>
    </div>
  )
}
