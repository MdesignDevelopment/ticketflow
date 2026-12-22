/**
 * The TicketFlow logo: a TF monogram on a teal tile, the F's middle arm in saffron (the "flow").
 * Drawn from plain bars on a 96 grid, so it needs no font and stays sharp down to 16px.
 * Colours are M.Design identity tokens, which keep their value in both themes.
 * The same mark as a file: /brand/ticketflow-mark.svg (use that where a URL is needed, e.g.
 * AppHeader's logoSrc). Favicon: app/icon.svg. Geometry: lib/brand-mark.ts.
 */
import { TF_MARK } from '@/lib/brand-mark'

export function TicketFlowMark({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      width={size}
      height={size}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ display: 'block', flex: 'none' }}
    >
      <rect width="96" height="96" rx={TF_MARK.radius} fill="var(--tile-teal)" />
      <path d={TF_MARK.letters} fill="var(--on-tile-teal)" />
      <rect {...TF_MARK.arm} fill="var(--saffron)" />
    </svg>
  )
}

/** Mark + "TicketFlow" wordmark, with an optional tagline under it. */
export default function TicketFlowLogo({
  size = 40,
  tagline,
  as: Name = 'span',
}: {
  size?: number
  tagline?: string
  /** Element for the name, e.g. 'h1' on the login page. */
  as?: 'span' | 'h1' | 'p'
}) {
  return (
    <span className="inline-flex items-center gap-3">
      <TicketFlowMark size={size} />
      <span className="flex flex-col">
        <Name className="label-lg" style={{ margin: 0, color: 'var(--ink)', fontWeight: 700, letterSpacing: '-0.01em' }}>
          Ticket<span style={{ color: 'var(--brand-strong)' }}>Flow</span>
        </Name>
        {tagline && <span className="body-sm" style={{ color: 'var(--ink-muted)' }}>{tagline}</span>}
      </span>
    </span>
  )
}
