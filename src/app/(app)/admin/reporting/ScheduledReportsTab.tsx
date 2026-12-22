import { EmptyState } from '@mdesign-solutions/ui'

/** Placeholder: there is no recurring-schedule feature yet. */
export default function ScheduledReportsTab() {
  return (
    <EmptyState title="No scheduled reports yet" icon="clock" pattern={false}>
      Recurring report generation isn&apos;t available yet. Once it is, reports you schedule will show up here.
    </EmptyState>
  )
}
