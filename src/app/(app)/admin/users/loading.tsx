import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

export default function AdminUsersLoading() {
  return (
    <div className="tf-page">
      <SkeletonGroup loading label="Loading users">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <Skeleton variant="block" width={160} height={28} />
              <Skeleton variant="block" width={220} height={14} />
            </div>
            <Skeleton variant="block" width={120} height={40} />
          </div>
          <div className="flex flex-col gap-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton variant="avatar" size="sm" />
                <div className="flex-1 min-w-0">
                  <Skeleton lines={2} />
                </div>
                <Skeleton variant="block" width={72} height={22} />
                <Skeleton variant="block" width={32} height={32} />
              </div>
            ))}
          </div>
        </div>
      </SkeletonGroup>
    </div>
  )
}
