import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { Camera, Copy, Plus, X } from '@/components/ui/icons'
import { useAuth } from '@/hooks/useAuth'
import { useRide } from '@/hooks/useRides'
import { useHasThreadPin } from '@/hooks/useThreadPin'
import { describeError } from '@/services/errors'
import { queryClient } from '@/services/queryClient'
import { clearRide, MAX_RIDE_PHOTOS, PLATE_MAX, type NewRide, type Ride } from '@/services/ride'
import { useRideUploads } from '@/stores/rideUploads'
import type { SafetyThread } from '@/types/activity'

const FIELD =
  'mt-1.5 min-h-11 w-full rounded-ctl border border-line-strong bg-abyss px-3 text-white uppercase placeholder:text-silver/70 placeholder:normal-case focus:border-cyan focus:outline-none'
const PICK =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-ctl border border-line px-3 text-sm text-silver hover:border-cyan hover:text-white has-focus-visible:outline-2 has-focus-visible:outline-cyan'

function Preview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <li className="relative">
      <img src={url} alt="" className="size-20 rounded-ctl object-cover" />
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full border border-line-strong bg-deep"
      >
        <X className="size-4" />
      </button>
    </li>
  )
}

interface RideFieldsProps {
  value: NewRide
  onChange: (value: NewRide) => void
  onClose: () => void
  circleName: string
  /** How many more photos this thread can take. */
  room?: number
  /** A plate that can't be changed any more, shown instead of the box. */
  lockedPlate?: string | null
}

/** A plate number and up to three photos, all optional. */
export function RideFields({ value, onChange, onClose, circleName, room = MAX_RIDE_PHOTOS, lockedPlate }: RideFieldsProps) {
  const add = (list: FileList | null) => {
    if (list?.length) onChange({ ...value, files: [...value.files, ...Array.from(list)].slice(0, room) })
  }
  const input = (label: string, camera: boolean) => (
    <label className={PICK}>
      {camera ? <Camera className="size-5" /> : <Plus className="size-5" />}
      {label}
      <input
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
        multiple={!camera}
        aria-label={label}
        className="sr-only"
        onChange={(e) => {
          add(e.target.files)
          e.target.value = ''
        }}
      />
    </label>
  )
  return (
    <fieldset className="mt-4 rounded-ctl border border-line p-3">
      <div className="flex items-center justify-between">
        <legend className="float-left text-sm font-medium">Your ride</legend>
        <button type="button" onClick={onClose} aria-label="Remove ride details" className="-m-2 grid size-11 place-items-center text-silver hover:text-white">
          <X className="size-5" />
        </button>
      </div>
      {lockedPlate ? (
        <p className="mt-1 text-sm text-silver">
          Plate <strong className="text-white">{lockedPlate}</strong> can’t be changed now. You can still add photos.
        </p>
      ) : (
      <label className="mt-1 block text-sm">
        Plate number
        <input
          value={value.plate ?? ''}
          onChange={(e) => onChange({ ...value, plate: e.target.value })}
          maxLength={PLATE_MAX}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="Like ABC 1234, or the body number"
          className={FIELD}
        />
      </label>
      )}
      {value.files.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-3">
          {value.files.map((file, i) => (
            <Preview key={i} file={file} onRemove={() => onChange({ ...value, files: value.files.filter((f) => f !== file) })} />
          ))}
        </ul>
      )}
      {value.files.length < room && (
        <div className="mt-3 flex flex-wrap gap-2">
          {input('Take a photo', true)}
          {input('Choose a photo', false)}
        </div>
      )}
      <p className="mt-3 text-xs text-silver">
        {circleName} can see this right away. It’s removed when the thread is let go.
      </p>
    </fieldset>
  )
}

export function AddRideButton({ onClick, label = 'Add your ride' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="mt-3 flex min-h-11 items-center gap-2 text-sm text-cyan hover:underline">
      <Plus className="size-5" aria-hidden="true" />
      {label}
    </button>
  )
}

/** What the circle gets to see: the plate, ready to copy, and the photos. */
function RideDetails({ ride, urls }: { ride: Ride; urls: Record<string, string> }) {
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const copy = (plate: string) =>
    void navigator.clipboard?.writeText(plate).then(
      () => setCopied(true),
      () => {},
    )
  return (
    <div className="mt-4 rounded-ctl border border-line bg-abyss p-3">
      {ride.plate && (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-silver">Plate number</p>
            <p className="text-lg font-semibold tracking-wider break-words select-all">{ride.plate}</p>
          </div>
          <Button variant="secondary" icon={<Copy className="size-4" aria-hidden="true" />} onClick={() => copy(ride.plate!)}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      )}
      {ride.photos.length > 0 && (
        <ul className={`flex flex-wrap gap-2 ${ride.plate ? 'mt-3' : ''}`}>
          {ride.photos.map((path, i) =>
            urls[path] ? (
              <li key={path}>
                <button type="button" onClick={() => setOpen(urls[path]!)} className="block rounded-ctl">
                  <img src={urls[path]} alt={`Ride photo ${i + 1}`} className="size-20 rounded-ctl object-cover" />
                </button>
              </li>
            ) : null,
          )}
        </ul>
      )}
      <Dialog open={open !== null} onClose={() => setOpen(null)} title="Ride photo">
        {open && <img src={open} alt="Ride, full size" className="max-h-[70dvh] w-full rounded-ctl object-contain" />}
      </Dialog>
    </div>
  )
}

/** Someone else's ride, if they added one. */
export function TheirRide({ thread, threadIds }: { thread: SafetyThread; threadIds: string[] }) {
  const { ride, urls } = useRide(thread.id, threadIds)
  return ride && <RideDetails ride={ride} urls={urls} />
}

interface MyRideProps {
  thread: SafetyThread
  threadIds: string[]
  circleName: string
  snapped: boolean
}

/** My ride on my running thread: what was sent, what's still going, and adding more. */
export function MyRide({ thread, threadIds, circleName, snapped }: MyRideProps) {
  const { user } = useAuth()
  const { ride, urls } = useRide(thread.id, threadIds)
  const job = useRideUploads((s) => s.jobs[thread.id])
  const [draft, setDraft] = useState<NewRide | null>(null)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const room = MAX_RIDE_PHOTOS - (ride?.photos.length ?? 0)
  // Once it has snapped, or if there's a PIN, what was given stays as it is.
  const hasPin = useHasThreadPin().data
  const locked = snapped || Boolean(hasPin && ride)
  const plateLocked = locked && Boolean(ride?.plate)
  const plate = draft?.plate?.trim()
  const plateChanged = !plateLocked && plate !== undefined && plate !== (ride?.plate ?? '')
  const canSend = Boolean(draft && (plateChanged || draft.files.length > 0))

  const remove = () => {
    if (!user) return
    setRemoving(true)
    setError(null)
    clearRide(user.id, thread.id)
      .then(() => queryClient.invalidateQueries({ queryKey: ['rides'] }), setError)
      .finally(() => setRemoving(false))
  }

  return (
    <>
      {ride && <RideDetails ride={ride} urls={urls} />}
      {job?.status === 'sending' && (
        <p role="status" className="mt-3 text-sm text-silver">
          Sending your ride details…
        </p>
      )}
      {job?.status === 'failed' && (
        <div className="mt-3">
          <Notice tone="error">
            Your thread is tied, but your ride details didn’t all send. {describeError(job.error)}{' '}
            <button type="button" className="text-cyan underline" onClick={() => void useRideUploads.getState().retry(thread.id)}>
              Try again
            </button>
          </Notice>
        </div>
      )}
      {error !== null && (
        <div className="mt-3">
          <Notice tone="error">{describeError(error)}</Notice>
        </div>
      )}
      {draft ? (
        <>
          <RideFields value={draft} onChange={setDraft} onClose={() => setDraft(null)} circleName={circleName} room={room} lockedPlate={plateLocked ? ride?.plate : null} />
          <Button
            className="mt-3"
            disabled={!canSend}
            onClick={() => {
              void useRideUploads.getState().send(thread.id, { plate: plateChanged ? plate : undefined, files: draft.files })
              setDraft(null)
            }}
          >
            Send to {circleName}
          </Button>
        </>
      ) : (
        !job && (
          <div className="flex flex-wrap items-center gap-x-6">
            {(!ride || room > 0 || !plateLocked) && (
              <AddRideButton
                label={ride ? 'Add or change' : 'Add your ride'}
                onClick={() => setDraft({ plate: plateLocked ? '' : (ride?.plate ?? ''), files: [] })}
              />
            )}
            {ride && !locked && (
              <button type="button" disabled={removing} onClick={remove} className="mt-3 min-h-11 text-sm text-silver hover:text-white">
                Remove
              </button>
            )}
          </div>
        )
      )}
    </>
  )
}
