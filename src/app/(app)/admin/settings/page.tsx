import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import PageHeader from '@/components/ui/PageHeader'
import { getDashboardSettingRows } from '@/lib/dashboard-settings.server'
import SettingsForm from './SettingsForm'
import { getSettingsPreview } from './getSettingsPreview'

export default async function AdminSettingsPage() {
  const session = await auth()
  if ((session?.user as { role?: string } | undefined)?.role !== 'ADMIN') redirect('/dashboard')

  const [rows, preview] = await Promise.all([getDashboardSettingRows(), getSettingsPreview()])

  return (
    <div className="tf-page">
      <PageHeader
        eyebrow="Admin"
        title="Settings"
        description="Thresholds behind the dashboards, reports and alerts. Each preview shows what a change does before you save it. Days are business days: weekends and Belgian public holidays are skipped."
      />
      <SettingsForm initialRows={rows} preview={preview} />
    </div>
  )
}
