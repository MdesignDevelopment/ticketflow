import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { validateSettings, type SettingKey } from '@/lib/dashboard-settings'
import { loadDashboardSettingRows } from '@/lib/dashboard-settings.server'

// The middleware lets EXTERN_PLUS reach /api/admin/*, so the role check here is mandatory.
async function requireAdmin() {
  const session = await auth()
  if (!session) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const user = session.user as { id?: string; role?: string } | undefined
  if (user?.role !== 'ADMIN') {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { userId: user?.id }
}

export async function GET() {
  const guard = await requireAdmin()
  if (guard.error) return guard.error
  return NextResponse.json({ rows: await loadDashboardSettingRows() })
}

export async function PUT(req: NextRequest) {
  const guard = await requireAdmin()
  if (guard.error) return guard.error

  const body = await req.json().catch(() => null)
  const values = body?.values
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    return NextResponse.json({ error: 'Body must be { values: { key: number } }' }, { status: 400 })
  }

  const rows = await loadDashboardSettingRows()
  const current = Object.fromEntries(rows.map(r => [r.key, r.value])) as Record<SettingKey, number>

  const result = validateSettings(values, current)
  if (!result.ok) return NextResponse.json({ errors: result.errors }, { status: 400 })

  const changed = Object.entries(result.values).filter(([key, v]) => current[key as SettingKey] !== v)
  if (changed.length) {
    await prisma.$transaction(
      changed.map(([key, value]) =>
        prisma.dashboardSetting.upsert({
          where: { key },
          create: { key, value: value as number, updatedById: guard.userId ?? null },
          update: { value: value as number, updatedById: guard.userId ?? null },
        }),
      ),
    )
  }

  return NextResponse.json({ rows: await loadDashboardSettingRows() })
}
