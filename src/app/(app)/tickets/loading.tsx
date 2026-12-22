import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

const panel = {
  background: 'var(--surface-000)',
  border: '1px solid var(--line)',
  borderRadius: 'var(--radius-md)',
}

export default function TicketsLoading() {
  return (
    <SkeletonGroup loading label="Loading tickets" className="tf-page">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton variant="block" width={120} height={28} />
          <Skeleton variant="block" width={140} height={14} />
        </div>
        <Skeleton variant="block" width={136} height={40} />
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3" style={{ ...panel, padding: 'var(--space-4)' }}>
        <div className="flex flex-wrap items-end gap-3">
          <Skeleton variant="block" width={320} height={40} />
          <Skeleton variant="block" width={96} height={40} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} variant="block" height={40} />
          ))}
        </div>
      </div>

      {/* Table */}
      <div style={{ ...panel, overflow: 'hidden' }}>
        <div className="flex items-center gap-4" style={{ padding: 'var(--space-3)', background: 'var(--surface-200)', borderBottom: '1px solid var(--line)' }}>
          {[120, 100, 120, 100, 100, 80, 90].map((w, i) => (
            <Skeleton key={i} variant="block" width={w} height={12} />
          ))}
        </div>
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4" style={{ padding: 'var(--space-3)', borderBottom: i < 11 ? '1px solid var(--line)' : undefined }}>
            <Skeleton variant="block" width={120} height={14} />
            <Skeleton variant="block" width={100} height={14} />
            <Skeleton variant="block" width={120} height={14} />
            <Skeleton variant="block" width={100} height={22} />
            <Skeleton variant="block" width={100} height={22} />
            <Skeleton variant="block" width={80} height={22} />
            <Skeleton variant="block" width={90} height={14} />
          </div>
        ))}
      </div>
    </SkeletonGroup>
  )
}
