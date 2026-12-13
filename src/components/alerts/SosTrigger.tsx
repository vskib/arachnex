import { useState } from 'react'
import { Siren } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { SharingControls } from '@/components/circle/SharingControls'
import { useCreateSos } from '@/hooks/useAlerts'
import { useCircleMembers, useMySharing } from '@/hooks/useCircle'
import { useCircleLocations, useNow } from '@/hooks/useLocation'
import { describeError } from '@/services/errors'
import type { CircleSummary } from '@/types/circle'
import { formatRelativeTime } from '@/utils/formatting'

interface SosTriggerProps {
  circles: CircleSummary[]
  circle: CircleSummary
  onSelectCircle: (id: string) => void
  myUserId: string
}

/** Choose a circle, see exactly what will be sent, then confirm. */
export function SosTrigger({ circles, circle, onSelectCircle, myUserId }: SosTriggerProps) {
  const [confirming, setConfirming] = useState(false)
  const create = useCreateSos()
  const members = useCircleMembers(circle.id)
  const sharing = useMySharing()
  const locations = useCircleLocations(circle.id)
  const now = useNow(15_000)

  const others = members.data?.filter((m) => m.userId !== myUserId) ?? []
  const mode = sharing.data?.[circle.id] ?? 'off'
  const myLocation = mode === 'on' ? locations.data?.find((l) => l.userId === myUserId) : undefined
  const alone = members.isSuccess && others.length === 0

  const locationLine = myLocation
    ? `Your last shared location, from ${formatRelativeTime(myLocation.receivedAt, now)}, will be included.`
    : mode === 'on'
      ? 'You’re sharing, but no location has been sent yet, so the alert may not include one.'
      : `You’re not sharing your location with ${circle.name}, so the alert won’t include one.`

  const closeDialog = () => {
    setConfirming(false)
    create.reset()
  }

  return (
    <section aria-labelledby="send-sos" className="rounded-panel border border-line bg-deep p-4 sm:p-5">
      <h2 id="send-sos" className="text-xl">
        Send an alert
      </h2>
      <label className="mt-4 flex flex-col gap-1.5 text-sm font-medium">
        Circle to alert
        <select
          value={circle.id}
          onChange={(e) => onSelectCircle(e.target.value)}
          className="min-h-11 rounded-ctl border border-line-strong bg-abyss px-3 text-base font-normal text-white focus:border-cyan focus:outline-none"
        >
          {circles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      {alone ? (
        <p className="mt-4 text-sm text-silver">
          You’re the only person in {circle.name}, so there’s no one to alert. Invite someone first.
        </p>
      ) : (
        <p className="mt-4 text-sm text-silver">{locationLine}</p>
      )}

      <button
        type="button"
        disabled={alone}
        onClick={() => setConfirming(true)}
        className="mt-5 flex min-h-16 w-full items-center justify-center gap-3 rounded-ctl bg-alert px-4 font-display text-lg font-semibold tracking-wide text-abyss transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Siren className="size-6" aria-hidden="true" />
        Send SOS
      </button>

      {mode !== 'on' && !alone && (
        <div className="mt-5 border-t border-line">
          <SharingControls circleId={circle.id} circleName={circle.name} mode={mode} compact />
        </div>
      )}

      <Dialog open={confirming} onClose={closeDialog} title={`Alert ${circle.name}?`} tone="danger">
        <p>
          {others.length === 1
            ? others[0]!.displayName
            : others.length > 1
              ? `All ${others.length} other members`
              : 'Everyone else in this circle'}{' '}
          will see this in ARACHNEX.
        </p>
        <p className="mt-2 text-sm text-silver">{locationLine}</p>
        <p className="mt-2 text-sm text-silver">
          It does not contact emergency services. If you’re in danger, call your local emergency number.
        </p>
        {create.isError && (
          <div className="mt-4">
            <Notice tone="error">
              <strong>Your SOS was not sent.</strong> {describeError(create.error)} If you need help now, call someone
              directly.
            </Notice>
          </div>
        )}
        <div className="mt-5 flex gap-2">
          <Button
            variant="danger"
            loading={create.isPending}
            onClick={() => create.mutate(circle.id, { onSuccess: closeDialog })}
          >
            {create.isError ? 'Try again' : 'Send SOS now'}
          </Button>
          <Button variant="ghost" disabled={create.isPending} onClick={closeDialog}>
            Don’t send
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
