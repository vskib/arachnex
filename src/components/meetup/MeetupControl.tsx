import { SkeletonMap } from '@/components/ui/Skeleton'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { MapPinned, Navigation } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { PlaceSearch } from '@/components/place/PlaceSearch'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { TextField } from '@/components/ui/TextField'
import { useCancelMeetup, useCreateMeetup, useMeetup, useRespondMeetup, useSetMeetupLate } from '@/hooks/useMeetup'
import { describeError } from '@/services/errors'
import type { Meetup } from '@/services/meetup'
import type { Spot } from '@/components/place/PlacePicker'
import { haversineMeters } from '@/utils/geo'
import type { MemberPresence } from '@/utils/presence'

const PlacePicker = lazy(() => import('@/components/place/PlacePicker'))

const MIN_ZOOM = 13
const HOUR = 3_600_000
const DELAYS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
]

const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function formatWhen(iso: string, now: Date): string {
  const at = new Date(iso)
  const day =
    at.toDateString() === now.toDateString()
      ? 'Today'
      : at.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  return `${day}, ${clock(at)}`
}

/** The value a datetime-local input wants: local time, no zone. */
function toLocalInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function MeetupForm({ circleId, start, onDone }: { circleId: string; start: { latitude: number; longitude: number } | null; onDone: () => void }) {
  const create = useCreateMeetup()
  const [name, setName] = useState('')
  const [when, setWhen] = useState(() => toLocalInput(new Date(Math.ceil((Date.now() + HOUR) / 900_000) * 900_000)))
  const [spot, setSpot] = useState<Spot | null>(null)
  // Where the map opens. Kept as it was then: a new object moves the map,
  // and my location refreshes while I'm picking the spot.
  const [target, setTarget] = useState(start)
  const [error, setError] = useState<string | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    const at = new Date(when)
    if (!name.trim()) return setError('Say where you’re meeting, like “SM”.')
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now() || at.getTime() > Date.now() + 7 * 24 * HOUR)
      return setError('Pick a time between now and a week from now.')
    if (!spot || spot.zoom < MIN_ZOOM) return setError('Zoom in and put the pin on the exact spot.')
    setError(null)
    create.mutate(
      { circleId, name: name.trim(), latitude: spot.latitude, longitude: spot.longitude, at },
      { onSuccess: onDone },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        label="Where are you meeting?"
        placeholder="SM, Lola’s house, the park"
        autoComplete="off"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField label="When" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      <PlaceSearch
        near={spot && spot.zoom >= MIN_ZOOM ? spot : target}
        onPick={(r) => {
          setTarget({ latitude: r.latitude, longitude: r.longitude })
          if (!name.trim()) setName(r.name.slice(0, 40))
        }}
      />
      <div>
        <p className="mb-1.5 text-sm font-medium">Tap the spot, or drag the map under the pin</p>
        <div className="h-56 overflow-hidden rounded-ctl border border-line-strong bg-abyss [@media(max-height:700px)]:h-40">
          <Suspense fallback={<SkeletonMap label="Loading map" />}>
            <PlacePicker target={target} radiusM={150} onMove={setSpot} />
          </Suspense>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      )}
      {create.isError && <Notice tone="error">{describeError(create.error)}</Notice>}
      <Button type="submit" loading={create.isPending}>
        Send to circle
      </Button>
    </form>
  )
}

function distance(from: MemberPresence, to: Meetup): string {
  if (!from.location || from.freshness !== 'live') return ''
  const m = haversineMeters(from.location, to)
  return m < 1000 ? ` · ${Math.max(10, Math.round(m / 10) * 10)} m away` : ` · ${(m / 1000).toFixed(1)} km away`
}

function MeetupDetails({ meetup, presences, now, onShowOnMap, onDone }: {
  meetup: Meetup
  presences: MemberPresence[]
  now: Date
  onShowOnMap: () => void
  onDone: () => void
}) {
  const respond = useRespondMeetup(meetup.id)
  const cancel = useCancelMeetup()
  const late = useSetMeetupLate(meetup.id)
  const [confirming, setConfirming] = useState(false)
  const me = presences.find((p) => p.isMe)
  const mine = me ? meetup.answers[me.member.userId]?.status : undefined
  const canCancel = me && (me.member.userId === meetup.createdBy || me.member.role !== 'member')
  const canArrive = now.getTime() >= new Date(meetup.meetAt).getTime() - 2 * HOUR
  const setter = presences.find((p) => p.member.userId === meetup.createdBy)
  const error = respond.error ?? late.error ?? cancel.error
  const myDelay = me ? (meetup.answers[me.member.userId]?.lateMinutes ?? null) : null

  const answer = (p: MemberPresence) => {
    const a = meetup.answers[p.member.userId]
    if (a?.status === 'arrived')
      return { tone: 'text-white', text: a.arrivedAt ? `Arrived ${clock(new Date(a.arrivedAt))}` : 'Arrived' }
    if (a?.status === 'going') {
      const delay = DELAYS.find((d) => d.minutes === a.lateMinutes)
      return { tone: 'text-white', text: `Going${delay ? ` · ${delay.label} late` : ''}${distance(p, meetup)}` }
    }
    if (a?.status === 'cant_go') return { tone: 'text-silver', text: 'Can’t go' }
    return { tone: 'text-silver', text: 'No answer yet' }
  }

  return (
    <div>
      <p className="text-sm text-silver">
        {formatWhen(meetup.meetAt, now)}
        {setter && ` · set by ${setter.isMe ? 'you' : setter.member.displayName}`}
      </p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {presences.map((p) => {
          const { tone, text } = answer(p)
          return (
            <li key={p.member.userId} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0 truncate font-medium">{p.isMe ? 'You' : p.member.displayName}</span>
              <span className={`shrink-0 ${tone}`}>{text}</span>
            </li>
          )
        })}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {mine !== 'arrived' && canArrive && (
          <Button onClick={() => respond.mutate('arrived')} disabled={respond.isPending}>
            I’m here
          </Button>
        )}
        {mine !== 'going' && mine !== 'arrived' && (
          <Button variant={canArrive ? 'secondary' : 'primary'} onClick={() => respond.mutate('going')} disabled={respond.isPending}>
            I’m going
          </Button>
        )}
        {mine !== 'cant_go' && mine !== 'arrived' && (
          <Button variant="secondary" onClick={() => respond.mutate('cant_go')} disabled={respond.isPending}>
            Can’t go
          </Button>
        )}
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${meetup.latitude.toFixed(6)},${meetup.longitude.toFixed(6)}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-ctl border border-line-strong px-4 text-sm font-medium hover:bg-panel"
        >
          <Navigation className="size-4" aria-hidden="true" />
          Directions
        </a>
        <Button variant="secondary" onClick={onShowOnMap}>
          Show on map
        </Button>
      </div>
      {mine === 'going' && meetup.canSayLate && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium">Running late?</p>
          <div className="flex flex-wrap gap-2">
            {DELAYS.map((d) => (
              <Button
                key={d.minutes}
                variant={myDelay === d.minutes ? 'primary' : 'secondary'}
                aria-pressed={myDelay === d.minutes}
                disabled={late.isPending}
                onClick={() => late.mutate(d.minutes)}
              >
                {d.label}
              </Button>
            ))}
            {myDelay !== null && (
              <Button variant="ghost" disabled={late.isPending} onClick={() => late.mutate(null)}>
                On time
              </Button>
            )}
          </div>
        </div>
      )}
      {mine === 'going' && (
        <p className="mt-3 text-sm text-silver">
          You’ll be marked as arrived when you get there, if you’re sharing your location with this circle and ARACHNEX is
          open.
        </p>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="error">{describeError(error)}</Notice>
        </div>
      )}
      {canCancel && (
        <div className="mt-4">
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">Cancel it for everyone?</span>
              <Button variant="secondary" loading={cancel.isPending} onClick={() => cancel.mutate(meetup.id, { onSuccess: onDone })}>
                Yes, cancel it
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                Keep it
              </Button>
            </div>
          ) : (
            <Button variant="ghost" onClick={() => setConfirming(true)}>
              Cancel meet-up
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

interface MeetupControlProps {
  circleId: string
  presences: MemberPresence[]
  now: Date
  onShowOnMap: (meetup: Meetup) => void
  /** Tells the map what to pin. */
  onMeetup: (meetup: Meetup | null) => void
}

/** The “Meet up” button on the map, which becomes the meet-up itself once there is one. */
export function MeetupControl({ circleId, presences, now, onShowOnMap, onMeetup }: MeetupControlProps) {
  const { data } = useMeetup(circleId)
  const [open, setOpen] = useState<'form' | 'details' | null>(null)
  const meetup = data?.meetup ?? null

  useEffect(() => {
    onMeetup(meetup)
  }, [meetup, onMeetup])

  if (!data?.available) return null

  const going = meetup ? presences.filter((p) => ['going', 'arrived'].includes(meetup.answers[p.member.userId]?.status ?? '')).length : 0
  const me = presences.find((p) => p.isMe)
  const close = () => setOpen(null)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(meetup ? 'details' : 'form')}
        className="pointer-events-auto flex min-h-11 max-w-full items-center gap-2 rounded-full border border-line-strong bg-deep/95 px-4 text-left text-sm font-medium hover:bg-panel"
      >
        <MapPinned className="size-4 shrink-0 text-cyan" aria-hidden="true" />
        {meetup ? (
          <span className="min-w-0">
            <span className="block truncate">
              {meetup.name} · {formatWhen(meetup.meetAt, now)}
            </span>
            <span className="block text-xs font-normal text-silver">{going} going</span>
          </span>
        ) : (
          'Meet up'
        )}
      </button>
      <Dialog open={open === 'form'} onClose={close} title="New meet-up">
        <MeetupForm circleId={circleId} start={me?.location ?? null} onDone={close} />
      </Dialog>
      <Dialog open={open === 'details' && meetup !== null} onClose={close} title={meetup ? `Meet at ${meetup.name}` : ''}>
        {meetup && (
          <MeetupDetails
            meetup={meetup}
            presences={presences}
            now={now}
            onDone={close}
            onShowOnMap={() => {
              close()
              onShowOnMap(meetup)
            }}
          />
        )}
      </Dialog>
    </>
  )
}
