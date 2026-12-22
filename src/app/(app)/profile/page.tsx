import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { Card } from '@mdesign-solutions/ui'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { ROLE_LABEL } from '@/lib/roles'
import PageHeader from '@/components/ui/PageHeader'
import ChangePasswordButton from './ChangePasswordButton'
import ThemeChoice from './ThemeChoice'
import AvailabilitySettings from './AvailabilitySettings'
import { dateToYmd, ymdToDate } from '@/lib/availability'
import { todayYmd } from '@/lib/availability.server'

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

  // Engineers and admins own tickets, so they can say when they're away. Past periods are not shown.
  const canBeAssigned = user.role === 'ADMIN' || user.role === 'ENGINEER'
  const today = todayYmd()
  const periods = canBeAssigned
    ? await prisma.unavailability.findMany({
        where: { userId, endDate: { gte: ymdToDate(today) } },
        orderBy: { startDate: 'asc' },
        select: { id: true, kind: true, startDate: true, endDate: true, note: true },
      })
    : []

  return (
    <div className="tf-page">
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
        <PageHeader title="My profile" description="Your account details, availability, password and appearance" />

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

        {canBeAssigned && (
          <Card title="Availability">
            <AvailabilitySettings
              today={today}
              periods={periods.map(p => ({ id: p.id, kind: p.kind, start: dateToYmd(p.startDate), end: dateToYmd(p.endDate), note: p.note }))}
            />
          </Card>
        )}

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
