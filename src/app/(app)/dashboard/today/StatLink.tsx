import type { ComponentProps } from 'react'
import NextLink from 'next/link'
import { Stat } from '@mdesign-solutions/ui'

/** A KPI tile that links to a ticket list or a section of the page. Server-safe. */
export default function StatLink({ href, ariaLabel, ...stat }: ComponentProps<typeof Stat> & { href: string; ariaLabel: string }) {
  return (
    <NextLink href={href} className="tf-stat-link" aria-label={ariaLabel}>
      <Stat {...stat} />
    </NextLink>
  )
}
