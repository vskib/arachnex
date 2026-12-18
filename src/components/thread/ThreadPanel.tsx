import { SkeletonForm } from '@/components/ui/Skeleton'
import { Cable } from '@/components/ui/icons'
import { RowButton } from '@/components/ui/grouped'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { Toggle } from '@/components/ui/Toggle'
import { useMySharing } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { usePlaces } from '@/hooks/usePlaces'
import { useCheckOnThread, useExtendThread, useReleaseThread, useThreads, useTieThread } from '@/hooks/useThreads'
import { useHasThreadPin } from '@/hooks/useThreadPin'
import { describeError, errorCode } from '@/services/errors'
import { PinDialog } from './PinDialog'
import type { SafetyThread } from '@/types/activity'
import {
  confirmedSnapped,
  formatClock,
  hasSnapped,
  minutesUntil,
  nextOccurrence,
  THREAD_MIN_MINUTES,
  THREAD_NOTE_MAX,
  threadProgress,
  threadTiming,
  timeFieldIn,
} from '@/utils/thread'
import type { NewRide } from '@/services/ride'
import { AddRideButton, MyRide, RideFields, TheirRide } from './Ride'
import { ThreadLine } from './ThreadLine'

const QUICK = [
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 240, label: '4 hours' },
]

const FIELD =
  'min-h-11 w-full rounded-ctl border border-line-strong bg-abyss px-3 text-white placeholder:text-silver/70 focus:border-cyan focus:outline-none'

interface ThreadPanelProps {
  circleId: string
  circleName: string
  myUserId: string
  /** Put the form behind a row. A running thread is never hidden. */
  collapsible?: boolean
}

/** This circle's safety threads: mine, or the form to tie one, then everyone else's. */
export function ThreadPanel({ circleId, circleName, myUserId, collapsible = false }: ThreadPanelProps) {
  const [open, setOpen] = useState(!collapsible)
  const threads = useThreads()
  const now = useNow(10_000)
  const sharing = useMySharing().data?.[circleId] === 'on'
  const here = threads.data?.filter((t) => t.circleId === circleId) ?? []
  const mine = here.find((t) => t.ownerId === myUserId)
  const others = here.filter((t) => t.ownerId !== myUserId)
  const isLate = (t: SafetyThread) => confirmedSnapped(t, threads.dataUpdatedAt, now)
  const threadIds = here.map((t) => t.id)

  // When my thread leaves the list (let go by hand or on arrival), keep a
  // copy long enough to show it being cut. A failed let-go keeps it listed,
  // so it never plays then.
  const [seen, setSeen] = useState<SafetyThread | null>(null)
  const [released, setReleased] = useState<SafetyThread | null>(null)
  const current = mine ?? null
  if (threads.data && current !== seen) {
    if (current) setReleased(null)
    else if (seen?.circleId === circleId) setReleased(seen)
    setSeen(current)
  }
  const letGo = !mine && released?.circleId === circleId ? released : null

  const list = (items: SafetyThread[], edge: 'border-t' | 'border-b') =>
    items.length > 0 && (
      <ul className={`divide-y divide-line ${edge} border-line`}>
        {items.map((t) => (
          <TheirThread key={t.id} thread={t} threadIds={threadIds} myUserId={myUserId} snapped={isLate(t)} now={now} />
        ))}
      </ul>
    )

  return (
    <section
      aria-label={collapsible ? 'Safety threads' : undefined}
      aria-labelledby={collapsible ? undefined : 'thread-heading'}
      className={collapsible ? '' : 'rounded-panel border border-line bg-deep'}
    >
      {/* Someone who is late comes before anything else. */}
      {list(others.filter(isLate), 'border-b')}
      {collapsible && !mine && !letGo && !(threads.isError && !threads.data) && (
        <RowButton
          icon={Cable}
          label="Tie a safety thread"
          sub="Your circle checks on you if you don’t arrive"
          open={open}
          onClick={() => setOpen(!open)}
        />
      )}
      <div className={!collapsible || open || mine || letGo || (threads.isError && !threads.data) ? 'p-4 sm:p-5' : 'hidden'}>
        {(!collapsible || mine || letGo) && (
          <h2 id="thread-heading" className="font-sans text-base font-semibold">
            {mine || letGo ? 'Your safety thread' : 'Heading out?'}
          </h2>
        )}
        {threads.isError && !threads.data ? (
          <div className="mt-3">
            <Notice tone="error">Couldn’t load safety threads. {describeError(threads.error)}</Notice>
          </div>
        ) : mine ? (
          <MyThread thread={mine} threadIds={threadIds} circleName={circleName} sharing={sharing} now={now} />
        ) : letGo ? (
          <>
            <Line thread={letGo} snapped={false} released now={now} onDone={() => setReleased(null)} />
            <p role="status" className="mt-4 text-sm">
              Thread let go. You’re safe.
            </p>
          </>
        ) : (
          open &&
          (threads.data ? (
            <TieForm circleId={circleId} circleName={circleName} sharing={sharing} now={now} />
          ) : (
            threads.isLoading && <SkeletonForm label="Loading safety threads" className="mt-3" />
          ))
        )}
      </div>
      {list(others.filter((t) => !isLate(t)), 'border-t')}
    </section>
  )
}

interface TieFormProps {
  circleId: string
  circleName: string
  /** Whether I share my location with this circle. */
  sharing: boolean
  now: Date
}

function TieForm({ circleId, circleName, sharing, now }: TieFormProps) {
  const tie = useTieThread()
  const hasPin = useHasThreadPin().data
  const places = usePlaces(circleId).data ?? []
  const [placeId, setPlaceId] = useState('')
  const [auto, setAuto] = useState(true)
  const [note, setNote] = useState('')
  const [time, setTime] = useState(() => timeFieldIn(60, new Date()))
  const [ride, setRide] = useState<NewRide | null>(null)
  const due = nextOccurrence(time, now)
  const tooSoon = due !== null && minutesUntil(due, now) < THREAD_MIN_MINUTES
  // Undefined again if someone removes the place meanwhile.
  const place = places.find((p) => p.id === placeId)
  const letsGo = auto && sharing
  const tomorrow = due !== null && due.getDate() !== now.getDate()

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    // The time may have passed while the form was open.
    const at = new Date()
    const target = nextOccurrence(time, at)
    if (!target) return
    const where = place ? (letsGo ? { placeId: place.id } : { note: place.name }) : { note: note.trim() || undefined }
    tie.mutate({
      circleId,
      minutes: minutesUntil(target, at),
      ...where,
      ...(ride && { ride: { plate: ride.plate?.trim() || undefined, files: ride.files } }),
    })
  }

  return (
    <form onSubmit={onSubmit}>
      <p className="mt-1 text-sm text-silver">
        Tie a thread to {circleName} and let go when you arrive. If you don’t, it snaps and they’re told to check on you,
        even if your phone has died.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_9rem]">
        <div>
          <label className="text-sm">
            Where to? <span className="text-silver">(optional)</span>
            {places.length > 0 ? (
              <select value={place?.id ?? ''} onChange={(e) => setPlaceId(e.target.value)} className={`mt-1.5 ${FIELD}`}>
                <option value="">Somewhere else</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : (
              <NoteField value={note} onChange={setNote} />
            )}
          </label>
          {places.length > 0 && !place && <NoteField value={note} onChange={setNote} label="Somewhere else" />}
        </div>
        <label className="text-sm">
          There by
          <input
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={`mt-1.5 ${FIELD}`}
          />
        </label>
      </div>
      {place && (
        <div className="mt-2">
          <Toggle
            label="Let go by itself when I get there"
            hint={
              sharing
                ? 'Keep ARACHNEX open, or open it when you arrive. It can’t notice while it’s closed.'
                : `Share your location with ${circleName} first.`
            }
            checked={letsGo}
            disabled={!sharing}
            onChange={setAuto}
          />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Set the time from now">
        {QUICK.map((q) => (
          <button
            key={q.minutes}
            type="button"
            onClick={() => setTime(timeFieldIn(q.minutes, new Date()))}
            className="min-h-11 rounded-ctl border border-line px-3 text-sm text-silver hover:border-cyan hover:text-white"
          >
            {q.label}
          </button>
        ))}
      </div>
      {ride ? (
        <RideFields value={ride} onChange={setRide} onClose={() => setRide(null)} circleName={circleName} />
      ) : (
        <AddRideButton onClick={() => setRide({ files: [] })} />
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" loading={tie.isPending} disabled={!due || tooSoon}>
          Tie a thread
        </Button>
        <p className="text-sm text-silver" aria-live="polite">
          {tooSoon
            ? `Pick a time at least ${THREAD_MIN_MINUTES} minutes away.`
            : due && `Snaps at ${formatClock(due)}${tomorrow ? ' tomorrow' : ''}.`}
        </p>
      </div>
      <p className="mt-4 text-xs text-silver">
        They see it when they have ARACHNEX open, or as a notification if they turned those on. It doesn’t send your location or call for help. In danger, call 911.
      </p>
      {hasPin === false && (
        <p className="mt-2 text-xs text-silver">
          If someone took your phone, they could let go of this for you.{' '}
          <Link to="/profile/pin" className="text-cyan underline">
            Set a PIN
          </Link>
        </p>
      )}
      {tie.isError && (
        <div className="mt-3">
          <Notice tone="error">{describeError(tie.error)}</Notice>
        </div>
      )}
    </form>
  )
}

interface NoteFieldProps {
  value: string
  onChange: (value: string) => void
  /** Only when no label is wrapped around it. */
  label?: string
}

function NoteField({ value, onChange, label }: NoteFieldProps) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      maxLength={THREAD_NOTE_MAX}
      aria-label={label}
      placeholder="Walking home from work"
      className={`mt-1.5 ${FIELD}`}
    />
  )
}

interface MyThreadProps {
  thread: SafetyThread
  threadIds: string[]
  circleName: string
  sharing: boolean
  now: Date
}

function MyThread({ thread, threadIds, circleName, sharing, now }: MyThreadProps) {
  const release = useReleaseThread()
  const extend = useExtendThread()
  const snapped = hasSnapped(thread, now)
  // The server decides when a PIN is needed: try without, and ask if it says so.
  const [asking, setAsking] = useState<'release' | number | null>(null)
  const failure = release.error ?? extend.error
  const error = asking === null && errorCode(failure) !== 'AX423' ? failure : null
  const busy = release.isPending || extend.isPending
  const ask = (what: 'release' | number) => ({
    onError: (err: unknown) => {
      if (errorCode(err) === 'AX423') setAsking(what)
    },
  })

  return (
    <>
      <Line thread={thread} snapped={snapped} now={now} />
      <p className="mt-4 text-sm" aria-live="polite">
        {!snapped
          ? `If you haven’t let go by ${formatClock(thread.dueAt)}, ${circleName} is told to check on you.`
          : thread.checkingBy
            ? `It snapped. ${thread.checkingBy.name} is checking on you, so let them know you’re OK.`
            : `It snapped, and ${circleName} can see you’re late. Let go if you’re safe.`}
      </p>
      {thread.place && (
        <p className="mt-2 text-sm text-silver">
          {sharing
            ? `It lets go by itself when you get to ${thread.place}, if ARACHNEX is open.`
            : `You’re not sharing your location with ${circleName}, so let go yourself when you get to ${thread.place}.`}
        </p>
      )}
      <MyRide thread={thread} threadIds={threadIds} circleName={circleName} snapped={snapped} />
      {error && (
        <div className="mt-3">
          <Notice tone="error">{describeError(error)}</Notice>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button loading={release.isPending} disabled={busy} onClick={() => release.mutate(thread.id, ask('release'))}>
          I’m safe, let go
        </Button>
        {[15, 60].map((minutes) => (
          <Button
            key={minutes}
            variant="secondary"
            disabled={busy}
            onClick={() => extend.mutate({ threadId: thread.id, minutes }, ask(minutes))}
          >
            {minutes === 60 ? '1 more hour' : `${minutes} more min`}
          </Button>
        ))}
      </div>
      {asking !== null && (
        <PinDialog
          action={asking === 'release' ? 'Let go' : asking === 60 ? 'Add 1 hour' : `Add ${asking} min`}
          onClose={() => {
            setAsking(null)
            release.reset()
            extend.reset()
          }}
          onSubmit={(pin) =>
            asking === 'release'
              ? release.mutateAsync({ threadId: thread.id, pin })
              : extend.mutateAsync({ threadId: thread.id, minutes: asking, pin })
          }
        />
      )}
    </>
  )
}

interface TheirThreadProps {
  thread: SafetyThread
  threadIds: string[]
  myUserId: string
  snapped: boolean
  now: Date
}

function TheirThread({ thread, threadIds, myUserId, snapped, now }: TheirThreadProps) {
  const navigate = useNavigate()
  const check = useCheckOnThread()
  const release = useReleaseThread()
  const iCheck = thread.checkingBy?.userId === myUserId
  const error = check.error ?? release.error
  const name = thread.ownerName

  return (
    <li className={`p-4 sm:p-5 ${snapped ? 'border-l-2 border-l-alert' : ''}`}>
      <div className="flex items-center gap-3">
        <Avatar name={name} url={thread.ownerAvatarUrl} size={38} />
        <h3 className="min-w-0 flex-1 font-sans text-base font-semibold break-words">
          {snapped ? `${name}’s thread snapped` : `${name} is on the way`}
        </h3>
      </div>
      <Line thread={thread} snapped={snapped} now={now} />
      <TheirRide thread={thread} threadIds={threadIds} />
      {snapped && (
        <>
          <p className="mt-4 text-sm" aria-live="polite">
            {iCheck
              ? `You’re checking on ${name}. Call or message them. Once you know they’re safe, close the thread.`
              : thread.checkingBy
                ? `${thread.checkingBy.name} is checking on them.`
                : `They haven’t let go or asked for more time. Nobody is checking on them yet.`}
          </p>
          {error && (
            <div className="mt-3">
              <Notice tone="error">{describeError(error)}</Notice>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {iCheck ? (
              <Button loading={release.isPending} onClick={() => release.mutate(thread.id)}>
                {name} is safe
              </Button>
            ) : (
              <Button
                variant={thread.checkingBy ? 'secondary' : 'primary'}
                loading={check.isPending}
                onClick={() => check.mutate(thread.id)}
              >
                {thread.checkingBy ? 'I’ll check instead' : 'I’ll check on them'}
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => void navigate('/', { state: { focusUserId: thread.ownerId } })}
            >
              Show on tracker
            </Button>
          </div>
        </>
      )}
    </li>
  )
}

/** The drawing, with the same facts in words under each end. */
interface LineProps {
  thread: SafetyThread
  snapped: boolean
  now: Date
  released?: boolean
  onDone?: () => void
}

function Line({ thread, snapped, now, released, onDone }: LineProps) {
  // Not confirmed yet: due, but the server hasn't been asked since.
  const waiting = !snapped && hasSnapped(thread, now)
  return (
    <div className="mt-3">
      {thread.place && <p className="text-sm break-words text-silver">Headed for {thread.place}</p>}
      {thread.note && <p className="text-sm break-words text-silver">{thread.note}</p>}
      <ThreadLine progress={threadProgress(thread, now)} snapped={snapped} released={released} onDone={onDone} />
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-silver">Tied {formatClock(thread.tiedAt)}</span>
        <strong className={`font-semibold ${snapped ? 'text-alert' : ''}`}>
          {waiting ? 'Due now' : <Countdown thread={thread} />}
        </strong>
        <span className="text-silver">Due {formatClock(thread.dueAt)}</span>
      </div>
    </div>
  )
}

/** Its own one-second tick, so the rest of the panel doesn't redraw every second. */
function Countdown({ thread }: { thread: SafetyThread }) {
  return <>{threadTiming(thread, useNow(1000))}</>
}
