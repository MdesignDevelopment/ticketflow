import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { brusselsYmd, isYmd } from '@/lib/time-frames'
import { getGeneralData } from '@/app/(app)/admin/internal-dashboard/general/getGeneralData'

/** GET ?from=yyyy-mm-dd&to=yyyy-mm-dd → GeneralData (ADMIN and EXTERN_PLUS; `parties` for ADMIN only). */
export async function GET(req: NextRequest) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (role !== 'ADMIN' && role !== 'EXTERN_PLUS') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { searchParams } = new URL(req.url)
  const now = new Date()
  const today = brusselsYmd(now)
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const data = await getGeneralData(isYmd(from) ? from : `${today.slice(0, 4)}-01-01`, isYmd(to) ? to : today, now)
  // Per-partner figures feed the ADMIN-only "Partner action items" panel; external roles don't get them.
  return NextResponse.json(role === 'ADMIN' ? data : { ...data, parties: [] })
}
