import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { isYmd } from '@/lib/time-frames'
import { getL2Data } from '@/app/(app)/admin/internal-dashboard/l2/getL2Data'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // The middleware lets EXTERN_PLUS reach /api/admin/*, so check the role here.
  if ((session.user as { role?: string }).role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  if (!isYmd(from) || !isYmd(to) || Number.isNaN(Date.parse(`${from}T00:00:00Z`)) || Number.isNaN(Date.parse(`${to}T00:00:00Z`)) || from > to) {
    return NextResponse.json({ error: 'from and to must be yyyy-mm-dd, from <= to' }, { status: 400 })
  }
  try {
    return NextResponse.json(await getL2Data({ from, to }))
  } catch (e) {
    console.error('l2 data failed', e)
    return NextResponse.json({ error: 'Could not load L2 data' }, { status: 500 })
  }
}
