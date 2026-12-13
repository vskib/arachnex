import { Link } from 'react-router'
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
    <div className="mx-auto max-w-2xl px-5 py-6 md:px-8 md:py-10">
      <h1 className="text-3xl">SOS</h1>
      <p className="mt-3 border-l-2 border-alert pl-3 text-sm">
        An SOS alerts the people in your circle, through ARACHNEX only. It does not contact emergency services, and
        delivery isn’t guaranteed: people get it when they have the app open, or as a notification if they turned those
        on. In danger, call your local emergency number first.
      </p>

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

      <div className="mt-8">
        {isLoading && <p className="text-silver">Loading…</p>}
        {!isLoading && !error && !circle && (
          <p className="text-silver">
            You need a circle before you can send an alert.{' '}
            <Link to="/circle" className="text-cyan hover:underline">
              Go to My circle
            </Link>
          </p>
        )}
        {circle && user && (
          <>
            {myOpenHere && circles.length > 1 && (
              <p className="mb-3 text-sm text-silver">{circle.name} already has your alert. You can alert another circle below.</p>
            )}
            {(!myOpenHere || circles.length > 1) && (
              <SosTrigger circles={circles} circle={circle} onSelectCircle={selectCircle} myUserId={user.id} />
            )}
          </>
        )}
      </div>

      {circle && closed.data && closed.data.length > 0 && (
        <section aria-labelledby="past-alerts" className="mt-10">
          <h2 id="past-alerts" className="font-sans text-base font-semibold">
            Past alerts in {circle.name}
          </h2>
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {closed.data.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-3">
                <span className="min-w-0 truncate">{a.senderId === user?.id ? 'You' : a.senderName}</span>
                <span className="shrink-0 text-silver">
                  {a.status === 'resolved' ? 'Resolved' : 'Cancelled'} ·{' '}
                  {new Date(a.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
