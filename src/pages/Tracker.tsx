import { SkeletonMap, SkeletonRows } from '@/components/ui/Skeleton'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ChevronUp, Radar } from '@/components/ui/icons'
import { MapView, type MapViewHandle } from '@/components/map/MapView'
import { MapControls } from '@/components/map/MapControls'
import { MeetupControl } from '@/components/meetup/MeetupControl'
import type { Meetup } from '@/services/meetup'
import { MemberPanel } from '@/components/map/MemberPanel'
import { TrackingStatus } from '@/components/map/TrackingStatus'
import { RedWeb } from '@/components/brand/webs'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import { useCircleMembers, useMySharing, useSelectedCircle } from '@/hooks/useCircle'
import { useOpenAlerts } from '@/hooks/useAlerts'
import { useIsWide } from '@/hooks/useIsDesktop'
import { useCircleLocations, useNow } from '@/hooks/useLocation'
import { useOnline } from '@/hooks/useOnline'
import { usePlaces } from '@/hooks/usePlaces'
import { useCircleRealtime } from '@/hooks/useRealtime'
import { describeError } from '@/services/errors'
import { useMapStore } from '@/stores/mapStore'
import type { Place } from '@/types/place'
import { useTrackingStore } from '@/stores/trackingStore'
import { buildPresence, deviceLocation, sortPresence, type MemberPresence } from '@/utils/presence'

// Padding when framing everyone: markers hang ~52px above their point, the
// controls sit top-right, and on smaller screens the bottom sheet covers the bottom.
const WIDE_FIT = { top: 130, right: 120, bottom: 70, left: 70 }
const SHEET_FIT = { top: 150, right: 80, bottom: 280, left: 50 }

const NO_PLACES: Place[] = []

function NoCircle() {
  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden">
      <RedWeb />
      <div className="relative max-w-sm px-6 text-center">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full border border-line-strong text-cyan">
          <Radar className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-2xl">No circle yet</h1>
        <p className="mt-2 text-silver">Create a circle, or join one with an invitation link or code, to see people on the map.</p>
        <Link
          to="/circle"
          className="mt-6 inline-flex min-h-11 items-center rounded-ctl bg-signal px-4 text-sm font-medium text-abyss hover:bg-signal-hover"
        >
          Go to My circle
        </Link>
      </div>
    </div>
  )
}

/** Navigation state: open the tracker with this member selected. */
export interface TrackerState {
  focusUserId?: string
}

export default function Tracker() {
  const { user } = useAuth()
  const { selected: circle, isLoading: circlesLoading, error: circlesError } = useSelectedCircle()
  const members = useCircleMembers(circle?.id)
  const locations = useCircleLocations(circle?.id)
  const { data: places = NO_PLACES } = usePlaces(circle?.id)
  const realtime = useCircleRealtime(circle?.id)
  const mySharing = useMySharing()
  const lastFix = useTrackingStore((s) => s.lastFix)
  const { selectedUserId, select } = useMapStore()
  const now = useNow(15_000)
  const mapRef = useRef<MapViewHandle>(null)
  const wide = useIsWide()
  const online = useOnline()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [meetup, setMeetup] = useState<Meetup | null>(null)
  const route = useLocation()
  const focusUserId = (route.state as TrackerState | null)?.focusUserId ?? null
  const { data: openAlerts } = useOpenAlerts()

  // A new circle starts with nothing selected, unless we were sent here to
  // look at someone (search, SOS). route.key makes a repeat visit count.
  useEffect(() => {
    select(focusUserId)
  }, [circle?.id, route.key, focusUserId, select])

  const presences = useMemo<MemberPresence[]>(() => {
    if (!user || !circle || !members.data) return []
    const list = buildPresence(members.data, locations.data ?? [], user.id, now)
    // While this device is sharing with this circle, show its own latest
    // fix (fresher than the server copy). Never shown when not sharing.
    if (mySharing.data?.[circle.id] === 'on' && lastFix) {
      const mine = list.find((p) => p.isMe)
      if (mine) {
        mine.location = deviceLocation(lastFix, user.id, circle.id)
        mine.freshness = 'live'
      }
    }
    for (const p of list) {
      p.sos = openAlerts?.some((a) => a.circleId === circle.id && a.senderId === p.member.userId)
    }
    return sortPresence(list)
  }, [user, circle, members.data, locations.data, mySharing.data, lastFix, openAlerts, now])

  if (circlesLoading) return <SkeletonMap label="Loading your circles" />
  if (!circle && circlesError) {
    return (
      <div className="max-w-xl px-5 py-10 md:px-8">
        <Notice tone="error">Couldn’t load your circles. {describeError(circlesError)}</Notice>
      </div>
    )
  }
  if (!circle || !user) return <NoCircle />

  const selected = presences.find((p) => p.member.userId === selectedUserId) ?? null
  const me = presences.find((p) => p.isMe)
  const anyLocated = presences.some((p) => p.location)
  const modes = Object.values(mySharing.data ?? {})
  // Offline, a failed refresh is expected and the banner already says so.
  const loadError = !online && members.data ? null : (members.error ?? locations.error)

  const showOnMap = (p: MemberPresence) => {
    if (p.location) mapRef.current?.flyTo(p.location.longitude, p.location.latitude)
    if (!wide) setSheetOpen(false)
  }
  const onSelect = (id: string | null) => {
    select(id)
    if (id && !wide) setSheetOpen(true)
  }

  const panel = members.isLoading ? (
    <SkeletonRows label="Loading members" className="p-4" />
  ) : (
    <MemberPanel
      presences={presences}
      selected={selected}
      onSelect={onSelect}
      onShowOnMap={showOnMap}
      now={now}
      realtime={realtime}
    />
  )

  return (
    <div className="flex h-full">
      <section className="relative min-w-0 flex-1" data-tour="tracker" aria-label={`${circle.name} map`}>
        <MapView
          ref={mapRef}
          presences={presences}
          places={places}
          meetup={meetup}
          selectedUserId={selectedUserId}
          onSelect={onSelect}
          now={now}
          frameKey={members.isSuccess && locations.isSuccess ? `${circle.id}:${focusUserId ? route.key : ''}` : null}
          fitPadding={wide ? WIDE_FIT : SHEET_FIT}
        />

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
          <div className="flex flex-col gap-2">
            <TrackingStatus modes={modes} now={now} />
            {loadError && (
              <div className="pointer-events-auto max-w-xs">
                <Notice tone="error">Couldn’t load locations. {describeError(loadError)}</Notice>
              </div>
            )}
            {!loadError && locations.isSuccess && !anyLocated && (
              <p className="max-w-xs rounded-panel border border-line bg-abyss/90 px-3 py-2 text-xs text-silver">
                No one in {circle.name} is sharing a location right now.
              </p>
            )}
          </div>
          <MapControls
            onZoomIn={() => mapRef.current?.zoomIn()}
            onZoomOut={() => mapRef.current?.zoomOut()}
            onRecenter={me?.location ? () => showOnMap(me) : null}
            onFitAll={anyLocated ? () => mapRef.current?.fitAll() : null}
          />
        </div>

        <div
          className={`absolute left-3 flex max-w-[calc(100%-1.5rem)] ${
            wide ? 'bottom-3' : 'bottom-[calc(11.5rem+var(--nav-space,0.75rem))] [@media(max-height:500px)]:bottom-[calc(7rem+var(--nav-space,0.75rem))]'
          }`}
        >
          <MeetupControl
            key={circle.id}
            circleId={circle.id}
            presences={presences}
            now={now}
            onMeetup={setMeetup}
            onShowOnMap={(m) => mapRef.current?.flyTo(m.longitude, m.latitude)}
          />
        </div>

        {/* Phones and tablets: bottom sheet */}
        {!wide && (
          <div
            className={`absolute inset-x-3 bottom-[var(--nav-space,0.75rem)] z-10 flex flex-col rounded-[1.25rem] border border-line-strong bg-deep transition-[max-height] duration-200 ${
              sheetOpen ? 'max-h-[72%]' : 'max-h-[9.5rem] [@media(max-height:500px)]:max-h-[5rem]'
            }`}
          >
            <button
              type="button"
              onClick={() => setSheetOpen((o) => !o)}
              aria-expanded={sheetOpen}
              aria-label={sheetOpen ? 'Collapse member list' : 'Expand member list'}
              className="flex w-full shrink-0 flex-col items-center pt-2 pb-1"
            >
              <span className="h-1 w-10 rounded-full bg-silver/40" aria-hidden="true" />
              <ChevronUp
                className={`mt-0.5 size-4 text-silver transition-transform ${sheetOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            <div className="min-h-0 overflow-y-auto">{panel}</div>
          </div>
        )}
      </section>

      {wide && (
        <aside className="w-80 shrink-0 overflow-y-auto border-l border-line bg-deep" aria-label="Circle members">
          {panel}
        </aside>
      )}
    </div>
  )
}
