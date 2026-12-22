'use client'

/**
 * Building blocks of the report-style dashboard pages (Trends, internal dashboard › Escalations):
 * a titled section with its one-line takeaway, a plain card, a footnote and a "Needs a decision" card.
 * Styles: the `tf-sec`, `tf-card`, `tf-note` and `tf-decision` rules in globals.css.
 */
import type { ReactNode } from 'react'
import { Button, Icon } from '@mdesign-solutions/ui'
import LinkButton from '@/components/ui/LinkButton'

export function Section({ title, takeaway, children }: { title: string; takeaway: ReactNode; children: ReactNode }) {
  return (
    <section className="tf-sec">
      <div className="tf-sec__head">
        <h2 className="heading-md">{title}</h2>
        <p className="body-ui">{takeaway}</p>
      </div>
      {children}
    </section>
  )
}

export function ReportCard({ title, sub, aside, children }: { title: string; sub?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  const head = (
    <div className="tf-card__head">
      <h3 className="heading-sm">{title}</h3>
      {sub && <p className="body-sm">{sub}</p>}
    </div>
  )
  return (
    <div className="tf-card print-avoid-break">
      {aside ? <div className="tf-card__top">{head}{aside}</div> : head}
      {children}
    </div>
  )
}

export const Note = ({ children }: { children: ReactNode }) => <p className="body-sm tf-note">{children}</p>

export type DecisionIcon = 'clock' | 'triangle-alert' | 'arrow-up-right' | 'file-text' | 'users' | 'list-checks' | 'circle-check' | 'network'

export interface DecisionProps {
  eyebrow: string
  icon: DecisionIcon
  /** The icon tile turns red (status-no) for an alarm. */
  alarm: boolean
  title: string
  text: string
  /** The next step (an app page, or a mailto: link); left out when the viewer can't open it or there is nowhere to go. */
  action?: { label: string; href: string } | null
}

export function DecisionCard({ eyebrow, icon, alarm, title, text, action }: DecisionProps) {
  return (
    <div className="tf-decision print-avoid-break">
      <div className={`tf-decision__icon${alarm ? ' is-alarm' : ''}`}><Icon name={icon} size={24} /></div>
      <div className="tf-decision__body">
        <span className="eyebrow tf-eyebrow">{eyebrow}</span>
        <h3 className="heading-sm">{title}</h3>
        <p className="body-ui">{text}</p>
        {action && (
          <div className="no-print">
            {action.href.startsWith('mailto:')
              ? <Button href={action.href} variant="ghost" size="sm" iconEnd="arrow-right">{action.label}</Button>
              : <LinkButton href={action.href} variant="ghost" size="sm" iconEnd="arrow-right">{action.label}</LinkButton>}
          </div>
        )}
      </div>
    </div>
  )
}
