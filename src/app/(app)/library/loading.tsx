import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

export default function LibraryLoading() {
  return (
    <div className="tf-page">
      <SkeletonGroup loading label="Loading library" className="mx-auto flex w-full max-w-[960px] flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col gap-2">
          <Skeleton variant="block" width={140} height={30} />
          <Skeleton variant="text" lines={1} width={360} />
        </div>
        {/* Tabs */}
        <Skeleton variant="block" height={44} />
        {/* Add form */}
        <Skeleton variant="card" lines={3} />
        {/* List rows */}
        <div className="flex flex-col gap-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} variant="block" height={48} />
          ))}
        </div>
      </SkeletonGroup>
    </div>
  )
}
