// The shared library of custom charts (Reporting > Saved charts). ADMIN only, enforced by the routes.
import { prisma } from '@/lib/prisma'
import { sanitizeChartConfig, type ChartConfig } from '@/lib/custom-chart'

export interface SavedChartSummary {
  id: string
  name: string
  config: ChartConfig
  createdByName: string
  updatedAt: string
}

export const MAX_SAVED_CHART_NAME = 120

export async function listSavedCharts(): Promise<SavedChartSummary[]> {
  const rows = await prisma.savedChart.findMany({ orderBy: { name: 'asc' }, include: { createdBy: { select: { name: true } } } })
  return rows.flatMap(r => {
    const config = sanitizeChartConfig(r.config)
    return config ? [{ id: r.id, name: r.name, config, createdByName: r.createdBy.name, updatedAt: r.updatedAt.toISOString() }] : []
  })
}

/** Validates a create (name and config required) or update (either) payload. */
export function checkSavedChart(body: unknown, opts: { requireAll: boolean }):
  { data: { name?: string; config?: ChartConfig } } | { error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const data: { name?: string; config?: ChartConfig } = {}
  if (b.name !== undefined || opts.requireAll) {
    const name = typeof b.name === 'string' ? b.name.trim() : ''
    if (!name) return { error: 'Give the chart a name.' }
    if (name.length > MAX_SAVED_CHART_NAME) return { error: `The name can have at most ${MAX_SAVED_CHART_NAME} characters.` }
    data.name = name
  }
  if (b.config !== undefined || opts.requireAll) {
    const config = sanitizeChartConfig(b.config)
    if (!config) return { error: 'Invalid chart settings.' }
    data.config = config
  }
  if (!data.name && !data.config) return { error: 'Nothing to change.' }
  return { data }
}
