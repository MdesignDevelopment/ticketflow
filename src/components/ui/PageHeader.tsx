import type { ReactNode } from 'react'

/**
 * The top of every app page: optional eyebrow / back link, the page title (h1), a one-line
 * description, and the page's actions on the right. Works in Server and Client Components.
 */
export default function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  back,
}: {
  title: ReactNode
  description?: ReactNode
  /** Uppercase label above the title. */
  eyebrow?: ReactNode
  /** Buttons on the right: at most one primary. */
  actions?: ReactNode
  /** A back link or Breadcrumbs, shown above the title. */
  back?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex flex-col gap-1">
        {back}
        {eyebrow && <p className="eyebrow uppercase" style={{ color: 'var(--brand-strong)' }}>{eyebrow}</p>}
        <h1 className="heading-md" style={{ color: 'var(--ink)', margin: 0 }}>{title}</h1>
        {description && (
          <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
