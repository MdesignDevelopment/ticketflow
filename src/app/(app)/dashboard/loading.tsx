import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

export default function DashboardLoading() {
  return (
    <SkeletonGroup loading label="Loading dashboard" className="tf-page">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton variant="block" width={80} height={12} />
          <Skeleton variant="block" width={300} height={28} />
          <Skeleton variant="block" width={380} height={16} />
        </div>
      </div>

      {/* View bar: tabs left, page actions right */}
      <div className="flex items-center justify-between" style={{ boxShadow: 'inset 0 -1px 0 var(--line)' }}>
        <Skeleton variant="block" width={160} height={32} />
        <div className="flex gap-2">
          <Skeleton variant="block" width={32} height={32} />
          <Skeleton variant="block" width={32} height={32} />
        </div>
      </div>

      {/* Alert */}
      <Skeleton variant="block" height={64} />

      {/* Six KPI tiles */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} variant="card" lines={1} />
        ))}
      </div>

      {/* Age + workload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Skeleton variant="block" height={360} />
        <Skeleton variant="block" height={360} />
      </div>

      {/* Waiting */}
      <Skeleton variant="block" height={360} />

      {/* L2 escalations */}
      <Skeleton variant="block" height={520} />

      {/* Three lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Skeleton variant="block" height={220} />
        <Skeleton variant="block" height={220} />
        <Skeleton variant="block" height={220} />
      </div>
    </SkeletonGroup>
  )
}
