import { sanitizeReportHtml } from '@/lib/report-html'

/** Renders stored report HTML (always sanitised first) with the M.Design rich-text styles and the figure styles. */
export default function ReportHtml({ html, className }: { html: string; className?: string }) {
  return (
    <div
      className={['md-richtext', 'tf-report', className].filter(Boolean).join(' ')}
      dangerouslySetInnerHTML={{ __html: sanitizeReportHtml(html) }}
    />
  )
}
