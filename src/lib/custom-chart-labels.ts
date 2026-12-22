// Words for custom chart categories and filter values. Server and client.
import { statusLabel, urgencyLabel } from '@/components/ui/TicketPills'
import { formatDayMonth } from '@/lib/business-days'
import type { Week } from '@/lib/be-calendar'
import { escalationReasonLabel } from '@/lib/escalation-reasons'
import { CHART_SPLIT_LABEL, NONE_KEY, type ChartConfig, type ChartField } from '@/lib/custom-chart'

/** CATEGORY_1 → "Category 1", MARLIN_ISSUE → "Marlin issue". */
const humanize = (v: string) => v.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase())

const NONE: Record<ChartField, string> = {
  designPartner: 'No design partner', subcontractor: 'No subcontractor', popZone: 'No pop zone', issueTopic: 'No topic',
  engineer: 'No engineer', urgency: 'Not specified', issueType: 'No issue type', category: 'No category', status: 'No status',
  escalationReason: 'Not escalated',
}

export function chartLabel(field: ChartField, key: string): string {
  if (key === NONE_KEY) return NONE[field]
  switch (field) {
    case 'status': return statusLabel(key)
    case 'urgency': return urgencyLabel(key)
    case 'issueType': case 'category': return humanize(key)
    case 'escalationReason': return escalationReasonLabel(key)
    default: return key
  }
}

/** A week on the chart's axis: its Monday, "7 Dec". */
export const chartWeekLabel = (w: Pick<Week, 'monday'>) => formatDayMonth(new Date(`${w.monday}T12:00:00Z`))

/** "Urgency: High, Medium · Design partner: YUNGO, BESIX +2", or null without filters. */
export function chartFilterText(c: ChartConfig): string | null {
  const parts = c.filters.filter(f => f.values.length).map(f => {
    const words = f.values.slice(0, 3).map(v => chartLabel(f.field, v)).join(', ')
    return `${CHART_SPLIT_LABEL[f.field]}: ${words}${f.values.length > 3 ? ` +${f.values.length - 3}` : ''}`
  })
  return parts.length ? parts.join(' · ') : null
}
