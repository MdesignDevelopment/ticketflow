import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

export default function TicketDetailLoading() {
  return (
    <div className="tf-page w-full">
      <SkeletonGroup loading label="Loading ticket" className="flex flex-col gap-6">
        {/* Breadcrumbs, number + pills, title + actions */}
        <div className="flex flex-col gap-3">
          <Skeleton variant="block" width={120} height={16} />
          <Skeleton variant="block" width={320} height={24} />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Skeleton variant="block" width={420} height={44} />
            <div className="flex gap-2">
              <Skeleton variant="block" width={40} height={40} />
              <Skeleton variant="block" width={88} height={40} />
              <Skeleton variant="block" width={160} height={40} />
            </div>
          </div>
        </div>

        {/* Status card, solution, attachments | who and where, classification */}
        <div className="tf-ticket">
          <div className="tf-ticket__col">
            <Skeleton variant="card" lines={3} />
            <Skeleton variant="card" lines={1} />
            <Skeleton variant="card" lines={3} />
          </div>
          <div className="tf-ticket__col">
            <Skeleton variant="card" lines={4} />
            <Skeleton variant="card" lines={4} />
          </div>
        </div>
      </SkeletonGroup>
    </div>
  )
}
