import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

export default function ReviewLoading() {
  return (
    <div className="tf-page">
      <SkeletonGroup loading label="Loading L2 requests">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton variant="block" width={220} height={28} />
            <Skeleton variant="block" width={320} height={14} />
          </div>
          <div className="flex flex-col gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton variant="block" width={96} height={18} />
                <div className="flex-1 min-w-0">
                  <Skeleton lines={1} />
                </div>
                <Skeleton variant="block" width={72} height={22} />
                <Skeleton variant="block" width={88} height={22} />
              </div>
            ))}
          </div>
        </div>
      </SkeletonGroup>
    </div>
  )
}
