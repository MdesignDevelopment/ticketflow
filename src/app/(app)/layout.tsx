import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import AppShell from '@/components/layout/AppShell'
import NotificationBell from '@/components/layout/NotificationBell'

export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session) redirect('/login')

  const user = session.user as any
  const isEngineer = user?.role === 'ENGINEER'
  const isAdmin = user?.role === 'ADMIN'

  return (
    <AppShell
      user={{ name: session.user?.name, email: session.user?.email, role: user?.role }}
      headerActions={
        (isEngineer || isAdmin) && user?.id
          ? <NotificationBell userId={user.id} isAdmin={isAdmin} />
          : null
      }
    >
      {children}
    </AppShell>
  )
}
