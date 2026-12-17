import { SkeletonForm } from '@/components/ui/Skeleton'
import { Link } from 'react-router'
import { Phone } from '@/components/ui/icons'
import { CARD, Group } from '@/components/ui/grouped'
import { AlertCard } from '@/components/alerts/AlertCard'
import { SosTrigger } from '@/components/alerts/SosTrigger'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import { useClosedAlerts, useOpenAlerts } from '@/hooks/useAlerts'
import { useSelectedCircle } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { describeError } from '@/services/errors'

export default function SOS() {
  const { user } = useAuth()
  const { circles, selected: circle, selectCircle, isLoading, error } = useSelectedCircle()
  const open = useOpenAlerts()
  const closed = useClosedAlerts(circle?.id)
  const now = useNow(15_000)
  const myOpenHere = open.data?.some((a) => a.senderId === user?.id && a.circleId === circle?.id)

  return (
    <div className="mx-auto max-w-xl px-5 py-6 md:px-8 md:py-10">
      <h1 className="text-3xl">SOS</h1>
      <div className={`mt-5 flex gap-3 px-3.5 py-3 ${CARD}`}>
        <Phone className="mt-0.5 size-5 shrink-0 text-cyan" aria-hidden="true" />
        <p className="min-w-0 text-sm text-silver">
        An SOS alerts the people in your circle, through ARACHNEX only. It does not contact emergency services, and
        delivery isn’t guaranteed: people get it when they have the app open, or as a notification if they turned those
        on. <strong className="font-medium text-white">In danger, call your local emergency number first.</strong>
        </p>
      </div>

      {(error ?? open.error) && (
        <div className="mt-6">
          <Notice tone="error">Couldn’t load alerts. {describeError(error ?? open.error)}</Notice>
        </div>
      )}

      {user && open.data && open.data.length > 0 && (
        <section aria-labelledby="open-alerts" className="mt-8">
          <h2 id="open-alerts" className="text-xl">
            Active alerts
          </h2>
          <div className="mt-3 flex flex-col gap-4">
            {open.data.map((a) => {
              const c = circles.find((x) => x.id === a.circleId)
              return (
                <AlertCard
                  key={a.id}
                  alert={a}
                  circleName={c?.name ?? 'Your circle'}
                  myUserId={user.id}
                  myRole={c?.myRole}
                  now={now}
                />
              )
            })}
          </div>
        </section>
      )}

      <div>
        {isLoading && <SkeletonForm label="Loading your circles" className="mt-5" />}
        {!isLoading && !error && !circle && (
          <p className="mt-5 text-silver">
            You need a circle before you can send an alert.{' '}
            <Link to="/circle" className="text-cyan hover:underline">
              Go to My circle
            </Link>
          </p>
        )}
        {circle && user && (
          <>
            {myOpenHere && circles.length > 1 && (
              <p className="mt-5 text-sm text-silver">{circle.name} already has your alert. You can alert another circle below.</p>
            )}
            {(!myOpenHere || circles.length > 1) && (
              <SosTrigger circles={circles} circle={circle} onSelectCircle={selectCircle} myUserId={user.id} />
            )}
          </>
        )}
      </div>

      {circle && closed.data && closed.data.length > 0 && (
        <Group title={`Past alerts in ${circle.name}`}>
          {closed.data.map((a) => (
            <div key={a.id} className="flex justify-between gap-3 px-3.5 py-3 text-sm">
              <span className="min-w-0 truncate font-medium">{a.senderId === user?.id ? 'You' : a.senderName}</span>
              <span className="shrink-0 text-silver">
                {a.status === 'resolved' ? 'Resolved' : 'Cancelled'} ·{' '}
                {new Date(a.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
            </div>
          ))}
        </Group>
      )}
    </div>
  )
}
