import { SkeletonRows } from '@/components/ui/Skeleton'
import { useState } from 'react'
import { MapPinHouse, Plus, Trash2 } from '@/components/ui/icons'
import { CARD, GROUP_TITLE, RowButton } from '@/components/ui/grouped'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { Toggle } from '@/components/ui/Toggle'
import { useCircleLocations, useNow } from '@/hooks/useLocation'
import { usePlaceAlerts, usePlaces, useRemovePlace, useSetPlaceAlerts } from '@/hooks/usePlaces'
import { describeError } from '@/services/errors'
import { useTrackingStore } from '@/stores/trackingStore'
import type { CircleMember } from '@/types/circle'
import type { CircleRole } from '@/types/database'
import type { Place } from '@/types/place'
import { formatRelativeTime } from '@/utils/formatting'
import { canRemovePlace } from '@/utils/permissions'
import { PlaceForm } from './PlaceForm'

interface PlacesSectionProps {
  circleId: string
  circleName: string
  members: CircleMember[]
  myUserId: string
  myRole: CircleRole
}

/** Saved places, who was last there, and my own choice to be announced. Mount with key={circleId}. */
export function PlacesSection({ circleId, circleName, members, myUserId, myRole }: PlacesSectionProps) {
  const places = usePlaces(circleId)
  const { data: alerts } = usePlaceAlerts()
  const { data: locations } = useCircleLocations(circleId)
  const lastFix = useTrackingStore((s) => s.lastFix)
  const announce = useSetPlaceAlerts(circleId)
  const remove = useRemovePlace()
  const now = useNow(30_000)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Place | null>(null)

  const me = members.find((m) => m.userId === myUserId)
  const others = members.filter((m) => m.userId !== myUserId && m.announcesPlaces && m.sharing === 'on')
  const on = me?.announcesPlaces ?? false
  const closeRemove = () => {
    if (remove.isPending) return
    setRemoving(null)
    remove.reset()
  }

  return (
    <section aria-labelledby="places-heading" className="mt-5">
      <h2 id="places-heading" className={GROUP_TITLE}>
        Places
      </h2>
      {places.isError && (
        <div className="mt-3">
          <Notice tone="error">Couldn’t load places. {describeError(places.error)}</Notice>
        </div>
      )}
      <div className={`mt-2 ${CARD}`}>
        {places.isLoading && <SkeletonRows label="Loading places" rows={2} className="p-3.5" />}
        {places.data && places.data.length > 0 && (
          <ul className="divide-y divide-line">
            {places.data.map((p) => {
              const here = alerts?.filter((a) => a.placeId === p.id) ?? []
              return (
                <li key={p.id} className="flex min-h-13 items-center gap-3 py-1 pr-1 pl-3.5">
                  <MapPinHouse className="size-5 shrink-0 text-cyan" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    {here.map((a) => (
                      <p key={a.key} className="truncate text-sm text-silver">
                        {a.userId === myUserId ? 'You' : a.userName} {a.kind} {formatRelativeTime(a.at, now)}
                      </p>
                    ))}
                  </div>
                  {canRemovePlace(myRole, p.createdBy === myUserId) && (
                    <button
                      type="button"
                      onClick={() => setRemoving(p)}
                      aria-label={`Remove ${p.name}`}
                      className="grid size-11 shrink-0 place-items-center rounded-ctl text-silver hover:text-white"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <RowButton icon={Plus} label="Add a place" onClick={() => setAdding(true)} />
        <div className="px-3.5 pb-3">
          <Toggle
            label={`Tell ${circleName} when I arrive or leave`}
            hint={
              me?.sharing === 'on'
                ? 'They see only your latest one. It’s hidden after 24 hours, and erased when you pause or stop sharing.'
                : 'Share your location with this circle first.'
            }
            checked={on && me?.sharing === 'on'}
            disabled={announce.isPending || me?.sharing !== 'on'}
            onChange={(next) => announce.mutate(next)}
          />
          {announce.isError && <Notice tone="error">{describeError(announce.error)}</Notice>}
          <p className="text-sm text-silver">
            {others.length > 0
              ? `Also announced: ${others.map((m) => m.displayName).join(', ')}.`
              : 'No one else has turned this on yet.'}{' '}
            Arrivals are noticed while that person’s ARACHNEX is open, or when they next open it.
          </p>
        </div>
      </div>

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a place">
        <PlaceForm circleId={circleId} start={lastFix ?? locations?.[0] ?? null} onDone={() => setAdding(false)} />
      </Dialog>
      <Dialog open={removing !== null} onClose={closeRemove} title={`Remove ${removing?.name ?? ''}?`} tone="danger">
        <p className="text-silver">No one in the circle will get alerts for it any more.</p>
        {remove.isError && (
          <div className="mt-4">
            <Notice tone="error">{describeError(remove.error)}</Notice>
          </div>
        )}
        <div className="mt-5 flex gap-2">
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() => removing && remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
          >
            Remove place
          </Button>
          <Button variant="ghost" onClick={closeRemove} disabled={remove.isPending}>
            Keep it
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
