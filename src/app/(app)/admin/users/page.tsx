import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { formatDate } from '@/lib/utils'
import PageHeader from '@/components/ui/PageHeader'
import NewUserForm from './NewUserForm'
import UsersTable from './UsersTable'

export default async function AdminUsersPage() {
  const session = await auth()
  if ((session?.user as any)?.role !== 'ADMIN') redirect('/dashboard')

  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      engineerPrefix: true,
      active: true,
      canReviewEscalations: true,
      createdAt: true,
      _count: { select: { tickets: true } },
    },
  })

  const rows = users.map(user => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as string,
    engineerPrefix: user.engineerPrefix,
    active: user.active,
    canReviewEscalations: user.canReviewEscalations,
    ticketCount: user._count.tickets,
    joined: formatDate(user.createdAt),
  }))

  return (
    <div className="tf-page">
      <PageHeader
        title="Users"
        description={`${users.length} user${users.length !== 1 ? 's' : ''} registered`}
        actions={<NewUserForm />}
      />
      <UsersTable users={rows} />
    </div>
  )
}
