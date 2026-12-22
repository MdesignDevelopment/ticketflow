import { EmptyState } from '@mdesign-solutions/ui'

/** Placeholder: there is no report-sharing feature yet. */
export default function SharedReportsTab() {
  return (
    <EmptyState title="No reports shared with you yet" icon="users" pattern={false}>
      Sharing isn&apos;t available yet. Once it is, reports other admins share with you will show up here.
    </EmptyState>
  )
}
