'use client'

import { Button, type ButtonProps } from '@mdesign-solutions/ui'
import { useRouter } from 'next/navigation'
import type { MouseEvent } from 'react'

/**
 * Returns an onClick for an <a href> that navigates with the Next.js router (no full page load),
 * while keeping ctrl/cmd/shift/middle-click and target="_blank" working as normal links.
 */
export function useClientNav() {
  const router = useRouter()
  return (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      event.currentTarget.target === '_blank' ||
      href.startsWith('#') // same-page anchor: let the browser jump to it
    ) return
    event.preventDefault()
    router.push(href)
  }
}

/** An M.Design Button that is a link to another page of the app (client-side navigation). */
export default function LinkButton({ href, onClick, ...props }: ButtonProps & { href: string }) {
  const nav = useClientNav()
  return (
    <Button
      {...props}
      href={href}
      onClick={(e) => {
        onClick?.(e as unknown as MouseEvent<HTMLButtonElement>)
        if (!props.target) nav(e as unknown as MouseEvent<HTMLAnchorElement>, href)
      }}
    />
  )
}
