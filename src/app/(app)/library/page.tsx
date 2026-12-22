import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import PageHeader from '@/components/ui/PageHeader'
import LibraryClient from './LibraryClient'
import ProfessionalRequestsTab from './ProfessionalRequestsTab'
import { isTab } from './tabs'

const loadProfessionalRequests = () =>
  prisma.professionalRequestSection.findMany({
    orderBy: [{ order: 'asc' }, { name: 'asc' }],
    include: { links: { orderBy: [{ order: 'asc' }, { title: 'asc' }] } },
  })

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role

  // External users see only the Professional request links, read-only (no tabs: there is just one).
  if (role !== 'ADMIN' && role !== 'ENGINEER') {
    const professionalRequests = await loadProfessionalRequests()
    return (
      <div className="tf-page">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6">
          <PageHeader title="Professional request" description="Links for professional requests, grouped by section" />
          <ProfessionalRequestsTab sections={professionalRequests} canManage={false} />
        </div>
      </div>
    )
  }

  const [issueTopics, popZones, solutionTopics, partners, solutions, docLinks, professionalRequests] = await Promise.all([
    prisma.issueTopic.findMany({ orderBy: { name: 'asc' } }),
    prisma.popZone.findMany({ orderBy: { name: 'asc' } }),
    prisma.solutionTopic.findMany({ orderBy: { name: 'asc' } }),
    prisma.partner.findMany({ orderBy: { name: 'asc' } }),
    prisma.solution.findMany({
      orderBy: { title: 'asc' },
      include: { createdBy: { select: { name: true } }, _count: { select: { tickets: true } } },
    }),
    prisma.documentation.findMany({ orderBy: [{ section: 'asc' }, { order: 'asc' }] }),
    loadProfessionalRequests(),
  ])

  return (
    <div className="tf-page">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6">
        <PageHeader
          title="Library"
          description="Manage issue topics, pop zones, partners, solution topics, documentation and professional request links"
        />
        <LibraryClient
          initialTab={isTab(tab) ? tab : undefined}
          issueTopics={issueTopics}
          popZones={popZones}
          solutionTopics={solutionTopics}
          partners={partners}
          solutions={solutions}
          docLinks={docLinks}
          professionalRequests={professionalRequests}
        />
      </div>
    </div>
  )
}
