'use client'

import { useState } from 'react'
import { Button } from '@mdesign-solutions/ui'
import NewTicketButton from '@/components/tickets/NewTicketButton'
import ExportDialog from './ExportDialog'

/**
 * The dashboard header's page actions: Export of the current view (opens the Export dialog with
 * filters), then New ticket (the view's one primary action, last). Icon-only at rest; the label
 * slides out on hover / keyboard focus (`tf-reveal` in globals.css) and is always read by screen readers.
 */
export default function HeaderActions({ view, scope }: { view: 'today' | 'trends'; scope: 'team' | 'mine' }) {
  const [exporting, setExporting] = useState(false)
  return (
    <div className="no-print flex items-center gap-2">
      <Button
        className="tf-reveal"
        variant="secondary"
        size="sm"
        iconStart="download"
        title={view === 'today' ? "Export today's lists" : 'Export tickets'}
        onClick={() => setExporting(true)}
      >
        Export
      </Button>
      <NewTicketButton className="tf-reveal" variant="primary" size="sm" iconStart="plus">
        New ticket
      </NewTicketButton>
      <ExportDialog open={exporting} onClose={() => setExporting(false)} kind={view} scope={scope} />
    </div>
  )
}

