'use client'

import { useRouter } from 'next/navigation'
import { Tag } from '@mdesign-solutions/ui'

export interface CorrectionFilter {
  label: string
  href: string
  active: boolean
}

/** The "Needs correction" quick filters: filter chips that navigate to their filtered list. */
export default function CorrectionFilters({ filters }: { filters: CorrectionFilter[] }) {
  const router = useRouter()
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Needs correction">
      {filters.map(f => (
        <Tag key={f.href} size="sm" selected={f.active} onSelectedChange={() => router.push(f.href)}>
          {f.label}
        </Tag>
      ))}
    </div>
  )
}
