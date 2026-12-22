'use client'

import { IconButton, Popover } from '@mdesign-solutions/ui'
import type { DashboardSettings } from '@/lib/dashboard-settings'
import { metricDefinition, type MetricId } from '@/lib/metric-definitions'

export type MetricInfoProps = { id: MetricId; settings: DashboardSettings } | { title: string; text: string }

/**
 * An info icon that shows the exact definition of a figure. Uses a Popover (opens on click or Enter/Space, so it
 * works with keyboard and touch; the DS Tooltip is hover and focus only).
 */
export default function MetricInfo(props: MetricInfoProps) {
  const { title, text } = 'id' in props ? metricDefinition(props.id, props.settings) : props
  return (
    <Popover
      title={title}
      width={300}
      placement="bottom-start"
      trigger={<IconButton icon="info" variant="ghost" size="sm" label={`What is ${title}?`} />}
    >
      <p className="body-sm" style={{ margin: 0 }}>{text}</p>
    </Popover>
  )
}
