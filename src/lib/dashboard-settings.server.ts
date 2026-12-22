// Server-side loaders for dashboard settings (the `server-only` package is not installed).
import { cache } from 'react'
import { prisma } from '@/lib/prisma'
import {
  DEFAULT_SETTINGS,
  SETTING_DEFS,
  isValidSettingValue,
  type DashboardSettings,
  type SettingKey,
} from '@/lib/dashboard-settings'

export interface DashboardSettingRow {
  key: SettingKey
  value: number
  defaultValue: number
  /** ISO timestamp of the last change, or null when the default is in use. */
  updatedAt: string | null
  /** Name of the user who made the last change. */
  updatedBy: string | null
}

async function loadStored() {
  return prisma.dashboardSetting.findMany({
    select: { key: true, value: true, updatedAt: true, updatedBy: { select: { name: true } } },
  })
}

/** Defaults merged with stored rows; unknown keys and out-of-range values fall back to the default. */
export const getDashboardSettings = cache(async (): Promise<DashboardSettings> => {
  const stored = await loadStored()
  const settings: DashboardSettings = { ...DEFAULT_SETTINGS }
  for (const row of stored) {
    if (isValidSettingValue(row.key, row.value)) settings[row.key as SettingKey] = row.value
  }
  return settings
})

/** One row per known setting, for the settings page. */
export async function loadDashboardSettingRows(): Promise<DashboardSettingRow[]> {
  const stored = await loadStored()
  const byKey = new Map(stored.map(r => [r.key, r]))
  return SETTING_DEFS.map(def => {
    const row = byKey.get(def.key)
    const valid = row && isValidSettingValue(def.key, row.value)
    return {
      key: def.key,
      value: valid ? row.value : def.defaultValue,
      defaultValue: def.defaultValue,
      updatedAt: valid ? row.updatedAt.toISOString() : null,
      updatedBy: valid ? (row.updatedBy?.name ?? null) : null,
    }
  })
}

/** Request-cached version for server components. Route handlers that write should call the uncached loader. */
export const getDashboardSettingRows = cache(loadDashboardSettingRows)
