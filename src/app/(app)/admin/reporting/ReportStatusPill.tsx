import { StatusPill } from '@mdesign-solutions/ui'

export default function ReportStatusPill({ status }: { status: 'DRAFT' | 'FINAL' }) {
  return status === 'FINAL'
    ? <StatusPill tone="success" icon="check">Final</StatusPill>
    : <StatusPill tone="neutral">Draft</StatusPill>
}
