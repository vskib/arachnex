import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CircleCheck, Crosshair, Eye, Navigation } from '@/components/ui/icons'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { useAcknowledgeSos, useCloseSos } from '@/hooks/useAlerts'
import { useCircleStore } from '@/stores/circleStore'
import { describeError } from '@/services/errors'
import type { SosAlert } from '@/types/activity'
import type { CircleRole } from '@/types/database'
import { canResolveAlert } from '@/utils/permissions'
import { formatAccuracy, formatCoordinates, formatRelativeTime } from '@/utils/formatting'

interface AlertCardProps {
  alert: SosAlert
  circleName: string
  myUserId: string
  myRole: CircleRole | undefined
  now: Date
}

/** An open alert, with the actions this person may take on it. */
export function AlertCard({ alert, circleName, myUserId, myRole, now }: AlertCardProps) {
  const navigate = useNavigate()
  const selectCircle = useCircleStore((s) => s.selectCircle)
  const acknowledge = useAcknowledgeSos()
  const close = useCloseSos()
  const [confirm, setConfirm] = useState<'resolved' | 'cancelled' | null>(null)

  const isMine = alert.senderId === myUserId
  const iAcknowledged = alert.acknowledgments.some((a) => a.userId === myUserId)
  const error = acknowledge.error ?? close.error
  const loc = alert.location

  const showOnTracker = () => {
    selectCircle(alert.circleId)
    void navigate('/', { state: { focusUserId: alert.senderId } })
  }

  return (
    <article className="rounded-panel border border-alert/60 bg-deep p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Avatar name={alert.senderName} url={alert.senderAvatarUrl} size={44} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xl">{isMine ? 'Your SOS is active' : `${alert.senderName} sent an SOS`}</h3>
          <p className="text-sm text-silver">
            {circleName} · {formatRelativeTime(alert.createdAt, now)}
          </p>
        </div>
      </div>

      {loc ? (
        <p className="mt-4 text-sm">
          {formatCoordinates(loc.latitude, loc.longitude)}
          <span className="block text-silver">
            {formatAccuracy(loc.accuracyM)}, from {formatRelativeTime(loc.receivedAt, now)}
          </span>
        </p>
      ) : (
        <p className="mt-4 text-sm text-silver">
          {isMine ? 'No location was included, because you weren’t sharing with this circle.' : 'No location was included.'}
        </p>
      )}

      <p className="mt-3 text-sm" aria-live="polite">
        {alert.acknowledgments.length > 0 ? (
          <>
            <CircleCheck className="mr-1.5 inline size-4 text-cyan" aria-hidden="true" />
            Seen by {alert.acknowledgments.map((a) => (a.userId === myUserId ? 'you' : a.name)).join(', ')}
          </>
        ) : (
          <span className="text-silver">No one has acknowledged this yet.</span>
        )}
      </p>

      {error && (
        <div className="mt-3">
          <Notice tone="error">{describeError(error)}</Notice>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!isMine && !iAcknowledged && (
          <Button
            icon={<Eye className="size-4" aria-hidden="true" />}
            loading={acknowledge.isPending}
            onClick={() => acknowledge.mutate(alert.id)}
          >
            I’ve seen this
          </Button>
        )}
        {!isMine && (
          <Button variant="secondary" icon={<Crosshair className="size-4" aria-hidden="true" />} onClick={showOnTracker}>
            Show on tracker
          </Button>
        )}
        {!isMine && loc && (
          <a
            href={`https://www.openstreetmap.org/directions?to=${loc.latitude.toFixed(6)}%2C${loc.longitude.toFixed(6)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-ctl border border-line-strong px-4 text-sm font-medium hover:border-cyan hover:bg-panel"
          >
            <Navigation className="size-4" aria-hidden="true" />
            Directions
          </a>
        )}
        {canResolveAlert(myRole, isMine) && (
          <Button variant={isMine ? 'primary' : 'ghost'} onClick={() => setConfirm('resolved')}>
            {isMine ? 'I’m safe now' : 'Mark as resolved'}
          </Button>
        )}
        {isMine && (
          <Button variant="ghost" onClick={() => setConfirm('cancelled')}>
            False alarm
          </Button>
        )}
      </div>

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'cancelled' ? 'Cancel this alert?' : 'Mark as resolved?'}
      >
        <p className="text-silver">
          {confirm === 'cancelled'
            ? `${circleName} will see that you cancelled it.`
            : isMine
              ? `${circleName} will see that you’re safe and the alert is over.`
              : `Only do this once you know ${alert.senderName} is safe. The alert closes for everyone.`}{' '}
          The location attached to the alert is erased.
        </p>
        <div className="mt-5 flex gap-2">
          <Button
            loading={close.isPending}
            onClick={() =>
              confirm &&
              close.mutate({ alertId: alert.id, outcome: confirm }, { onSettled: () => setConfirm(null) })
            }
          >
            {confirm === 'cancelled' ? 'Cancel alert' : 'Mark as resolved'}
          </Button>
          <Button variant="ghost" disabled={close.isPending} onClick={() => setConfirm(null)}>
            Keep it open
          </Button>
        </div>
      </Dialog>
    </article>
  )
}
