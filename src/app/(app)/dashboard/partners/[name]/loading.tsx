import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

export default function PartnerDetailLoading() {
  return (
    <SkeletonGroup loading label="Loading partner report" className="tf-page">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <Skeleton variant="block" width={140} height={16} />
        <Skeleton variant="block" width={100} height={14} />
        <Skeleton variant="block" width={240} height={30} />
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} variant="card" lines={1} />
        ))}
      </div>

      {/* Charts */}
      <Skeleton variant="block" height={280} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Skeleton variant="block" height={260} />
        <Skeleton variant="block" height={260} />
      </div>
      <Skeleton variant="block" height={260} />

      {/* Ticket table */}
      <Skeleton variant="block" height={400} />
    </SkeletonGroup>
  )
}
