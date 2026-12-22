import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { formatDate } from '@/lib/utils'
import PageHeader from '@/components/ui/PageHeader'
import AddSolutionForm from './AddSolutionForm'
import SolutionsTable from './SolutionsTable'

export default async function KnowledgeBasePage() {
  const session = await auth()
  const userId = (session?.user as any)?.id

  const solutions = await prisma.solution.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      createdBy: { select: { id: true, name: true } },
      _count: { select: { tickets: true } },
    },
  })

  return (
    <div className="tf-page">
      <div className="flex w-full max-w-[960px] flex-col gap-6">
        <PageHeader
          title="Knowledge Base"
          description={`${solutions.length} solution${solutions.length !== 1 ? 's' : ''} documented`}
          actions={<AddSolutionForm />}
        />

        <SolutionsTable
          rows={solutions.map(sol => ({
            id: sol.id,
            title: sol.title,
            description: sol.description,
            category: sol.category,
            author: sol.createdBy.name,
            ticketCount: sol._count.tickets,
            created: formatDate(sol.createdAt),
          }))}
        />
      </div>
    </div>
  )
}
