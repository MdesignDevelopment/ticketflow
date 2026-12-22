import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getTicketFormOptions } from '@/lib/ticket-form'

/** Choices and defaults for the "new ticket" dialog (see src/lib/ticket-form.ts). */
export async function GET() {
  const session = await auth()
  const user = session?.user as { id?: string; role?: string } | undefined
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (user.role !== 'ADMIN' && user.role !== 'ENGINEER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const options = await getTicketFormOptions(user.id)
  return NextResponse.json(options, { headers: { 'Cache-Control': 'no-store' } })
}
