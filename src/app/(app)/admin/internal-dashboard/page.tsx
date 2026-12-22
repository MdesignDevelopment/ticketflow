import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import InternalDashboardClient from './InternalDashboardClient'

export default async function InternalDashboardPage() {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (role !== 'ADMIN' && role !== 'EXTERN_PLUS') redirect('/dashboard')

  return (
    <InternalDashboardClient role={role} />
  )
}
