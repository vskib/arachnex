import { useState } from 'react'
import { MapPin, Siren, UsersRound } from '@/components/ui/icons'
import { Group } from '@/components/ui/grouped'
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
    <div>
      {/* The button sits in the middle of a web: the one screen that isn’t a list of cards. */}
      <div className="relative isolate mt-3 grid place-items-center py-8">
        <svg
          viewBox="-100 -100 200 200"
          className="pointer-events-none absolute inset-0 -z-10 m-auto size-64 text-line-strong"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.6"
          aria-hidden="true"
        >
          <path d="M0-100V100M-100 0H100M-71-71 71 71M-71 71 71-71" opacity="0.5" />
          <path d="M0-84Q26-64 59-59Q64-26 84 0Q64 26 59 59Q26 64 0 84Q-26 64-59 59Q-64 26-84 0Q-64-26-59-59Q-26-64 0-84Z" />
          <path d="M0-98Q30-75 69-69Q75-30 98 0Q75 30 69 69Q30 75 0 98Q-30 75-69 69Q-75 30-98 0Q-75-30-69-69Q-30-75 0-98Z" opacity="0.6" />
        </svg>
        <button
          type="button"
          disabled={alone}
          onClick={() => setConfirming(true)}
          className="flex size-44 flex-col items-center justify-center gap-2 rounded-full bg-alert font-display text-lg font-semibold tracking-wide text-abyss ring-8 ring-abyss transition hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Siren className="size-10" aria-hidden="true" />
          Send SOS
        </button>
      </div>
      <label className="mx-auto flex min-h-11 w-fit max-w-full items-center gap-2 rounded-full border border-line-strong bg-panel px-4">
        <UsersRound className="size-5 shrink-0 text-cyan" aria-hidden="true" />
        <span className="shrink-0 text-sm text-silver" aria-hidden="true">to</span>
        <select
          value={circle.id}
          onChange={(e) => onSelectCircle(e.target.value)}
          aria-label="Circle to alert"
          className="min-h-11 min-w-0 flex-1 truncate bg-panel font-medium text-white"
        >
          {circles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {!alone && <p className="mt-2 text-center text-sm text-silver">You’ll be asked to confirm before it’s sent.</p>}

      <Group title="What gets sent">
        <div className="flex items-center gap-3 px-3.5 py-3">
          <MapPin className={`size-5 shrink-0 ${myLocation ? 'text-live' : 'text-cyan'}`} aria-hidden="true" />
          <p className="min-w-0 text-sm text-silver">
            {alone ? `You’re the only person in ${circle.name}, so there’s no one to alert. Invite someone first.` : locationLine}
          </p>
        </div>
        {mode !== 'on' && !alone && (
          <div className="px-3.5">
            <SharingControls circleId={circle.id} circleName={circle.name} mode={mode} compact />
          </div>
        )}
      </Group>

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
            variant="sos"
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
    </div>
  )
}
