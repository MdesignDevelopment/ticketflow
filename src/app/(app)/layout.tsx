import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import AppShell from '@/components/layout/AppShell'
import NotificationBell from '@/components/layout/NotificationBell'
import { pendingReviewCount, reviewerOf } from '@/lib/escalation/reviewers.server'

export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session) redirect('/login')

  const user = session.user as { id?: string; role?: string } | undefined
  const isEngineer = user?.role === 'ENGINEER'
  const isAdmin = user?.role === 'ADMIN'
  // Admins and allowed reviewers get "L2 review" in the nav, with the pending requests they may decide.
  const reviewer = await reviewerOf(user?.id)
  const reviewCount = reviewer ? await pendingReviewCount(reviewer.id) : null

  return (
    <AppShell
      user={{ name: session.user?.name, email: session.user?.email, role: user?.role }}
      reviewCount={reviewCount}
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
