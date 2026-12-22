import { Skeleton, SkeletonGroup } from '@mdesign-solutions/ui'

export default function ProfileLoading() {
  return (
    <div className="tf-page">
      <SkeletonGroup loading label="Loading profile" className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton variant="block" width={160} height={30} />
          <Skeleton variant="text" lines={1} width={300} />
        </div>
        <Skeleton variant="card" lines={5} />
        <Skeleton variant="card" lines={2} />
        <Skeleton variant="card" lines={2} />
      </SkeletonGroup>
    </div>
  )
}
