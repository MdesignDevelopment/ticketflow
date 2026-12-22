import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { Card } from '@mdesign-solutions/ui'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { ROLE_LABEL } from '@/lib/roles'
import PageHeader from '@/components/ui/PageHeader'
import ChangePasswordButton from './ChangePasswordButton'
import ThemeChoice from './ThemeChoice'

export const dynamic = 'force-dynamic'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
      <dt className="body-sm sm:w-40" style={{ color: 'var(--ink-muted)' }}>{label}</dt>
      <dd className="body-sm m-0" style={{ color: 'var(--ink)' }}>{value}</dd>
    </div>
  )
}

export default async function ProfilePage() {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) notFound()

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, role: true, engineerPrefix: true, createdAt: true },
  })
  if (!user) notFound()

  return (
    <div className="tf-page">
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
        <PageHeader title="My profile" description="Your account details, password and appearance" />

        <Card title="Account">
          <dl className="m-0 flex flex-col gap-3">
            <Row label="Name" value={user.name} />
            <Row label="Email" value={user.email} />
            <Row label="Role" value={ROLE_LABEL[user.role] ?? user.role} />
            {user.engineerPrefix != null && <Row label="Engineer prefix" value={String(user.engineerPrefix)} />}
            <Row label="Member since" value={format(user.createdAt, 'd MMMM yyyy')} />
          </dl>
          <p className="body-sm mt-4" style={{ color: 'var(--ink-muted)', marginBottom: 0 }}>
            Your name and email are managed by an administrator.
          </p>
        </Card>

        <Card title="Security">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="body-sm m-0" style={{ color: 'var(--ink-muted)' }}>
              Choose a new password for signing in to TicketFlow.
            </p>
            <ChangePasswordButton />
          </div>
        </Card>

        <Card title="Appearance">
          <ThemeChoice />
        </Card>
      </div>
    </div>
  )
}
