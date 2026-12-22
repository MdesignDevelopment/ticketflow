'use client'

import type { ComponentProps, ReactNode } from 'react'
import NextLink from 'next/link'
import { Link } from '@mdesign-solutions/ui'

type DsLinkProps = Omit<ComponentProps<typeof Link>, 'asChild' | 'href' | 'children'>

/**
 * A DS `Link` that navigates with `next/link`. Use this from **Server Components** instead of
 * `<Link asChild><NextLink …/></Link>`: there the NextLink element reaches the client-side `asChild`
 * as a lazy RSC reference, and its `React.Children.only` throws during SSR. Built here, on the
 * client, the child is a real element. In Client Components either form works.
 */
export default function AppLink({ href, children, className, ...link }: DsLinkProps & { href: string; children: ReactNode; className?: string }) {
  return (
    <Link asChild {...link}>
      <NextLink href={href} className={className}>{children}</NextLink>
    </Link>
  )
}
