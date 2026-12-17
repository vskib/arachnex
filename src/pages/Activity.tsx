import { SkeletonRows } from '@/components/ui/Skeleton'
import { Link } from 'react-router'
import { MessageSquare } from '@/components/ui/icons'
import { Disclosure, Group } from '@/components/ui/grouped'
import { ActivityTimeline } from '@/components/activity/ActivityTimeline'
import { CheckInForm } from '@/components/activity/CheckInForm'
import { ThreadPanel } from '@/components/thread/ThreadPanel'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import { useCircleActivity } from '@/hooks/useActivity'
import { useSelectedCircle } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { describeError } from '@/services/errors'

export default function Activity() {
  const { user } = useAuth()
  const { selected: circle, isLoading, error } = useSelectedCircle()
  const activity = useCircleActivity(circle?.id)
  const now = useNow(60_000)
  const entries = activity.data?.pages.flat() ?? []

  return (
    <div className="mx-auto max-w-2xl px-5 py-6 md:px-8 md:py-10">
      <h1 className="text-3xl">Activity</h1>
      {isLoading && <SkeletonRows label="Loading activity" className="mt-6" />}
      {error && (
        <div className="mt-6">
          <Notice tone="error">Couldn’t load your circles. {describeError(error)}</Notice>
        </div>
      )}
      {!isLoading && !error && !circle && (
        <p className="mt-3 text-silver">
          You’ll see joins, check-ins and alerts here once you’re in a circle.{' '}
          <Link to="/circle" className="text-cyan hover:underline">
            Go to My circle
          </Link>
        </p>
      )}
      {circle && (
        <>
          <div data-tour="thread">
            <Group title="Safety">
              {user && <ThreadPanel key={circle.id} circleId={circle.id} circleName={circle.name} myUserId={user.id} collapsible />}
              <Disclosure key={`check-in:${circle.id}`} icon={MessageSquare} label="Check in" sub={`Tell ${circle.name} how you’re doing`}>
                <CheckInForm circleId={circle.id} circleName={circle.name} />
              </Disclosure>
            </Group>
          </div>
          <div className="mt-5">
            {activity.isLoading && <SkeletonRows label="Loading activity" rows={5} />}
            {activity.isError && (
              <Notice tone="error">Couldn’t load the activity. {describeError(activity.error)}</Notice>
            )}
            <ActivityTimeline entries={entries} myUserId={user?.id} now={now} />
            {activity.hasNextPage && (
              <Button
                variant="secondary"
                className="mt-6"
                loading={activity.isFetchingNextPage}
                onClick={() => void activity.fetchNextPage()}
              >
                Show older
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
