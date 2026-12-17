import { SkeletonMap } from '@/components/ui/Skeleton'
import { lazy, Suspense, useState, type FormEvent } from 'react'
import { LocateFixed } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { PlaceSearch } from './PlaceSearch'
import { Notice } from '@/components/ui/Notice'
import { TextField } from '@/components/ui/TextField'
import { useAddPlace } from '@/hooks/usePlaces'
import { describeError } from '@/services/errors'
import { sanitizePosition } from '@/utils/geo'
import { PLACE_NAME_MAX, placeNameSchema } from '@/utils/validation'
import type { Spot } from './PlacePicker'

// MapLibre is large; load it only when someone adds a place.
const PlacePicker = lazy(() => import('./PlacePicker'))

const SIZES = [
  { radiusM: 100, label: 'A house (100 m)' },
  { radiusM: 150, label: 'A building or small school (150 m)' },
  { radiusM: 300, label: 'A campus or mall (300 m)' },
  { radiusM: 600, label: 'A neighbourhood (600 m)' },
]

/** Further out than this, the pin could be streets away from what was meant. */
const MIN_ZOOM = 13

interface PlaceFormProps {
  circleId: string
  start: { latitude: number; longitude: number } | null
  onDone: () => void
}

export function PlaceForm({ circleId, start, onDone }: PlaceFormProps) {
  const add = useAddPlace()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string>()
  const [radiusM, setRadiusM] = useState(150)
  const [target, setTarget] = useState(start)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [mapError, setMapError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)

  function useMyLocation() {
    setMapError(null)
    if (!navigator.geolocation) {
      setMapError('This browser can’t find your location. Move the map instead.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        const fix = sanitizePosition(pos)
        if (fix) setTarget({ latitude: fix.latitude, longitude: fix.longitude })
      },
      () => {
        setLocating(false)
        setMapError('Couldn’t find your location. Move the map instead.')
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    )
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setMapError(null)
    const parsed = placeNameSchema.safeParse(name)
    setNameError(parsed.success ? undefined : parsed.error.issues[0]?.message)
    const precise = spot !== null && spot.zoom >= MIN_ZOOM
    if (!precise) setMapError('Zoom in and put the pin on the exact spot.')
    if (!parsed.success || !precise) return
    add.mutate(
      { circleId, name: parsed.data, latitude: spot.latitude, longitude: spot.longitude, radiusM },
      { onSuccess: onDone },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        label="Name"
        placeholder="Home, school, Lola’s house"
        autoComplete="off"
        maxLength={PLACE_NAME_MAX}
        value={name}
        error={nameError}
        onChange={(e) => {
          setName(e.target.value)
          setNameError(undefined)
        }}
      />
      <PlaceSearch
        near={spot && spot.zoom >= MIN_ZOOM ? spot : target}
        onPick={(r) => {
          setTarget({ latitude: r.latitude, longitude: r.longitude })
          if (!name.trim()) setName(r.name.slice(0, PLACE_NAME_MAX))
        }}
      />
      <div>
        <p className="mb-1.5 text-sm font-medium">Where</p>
        <div className="h-64 overflow-hidden rounded-ctl border border-line-strong bg-abyss [@media(max-height:700px)]:h-48">
          <Suspense fallback={<SkeletonMap label="Loading map" />}>
            <PlacePicker target={target} radiusM={radiusM} onMove={setSpot} />
          </Suspense>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-silver">Tap the place, or drag the map under the pin.</p>
          <Button
            variant="secondary"
            icon={<LocateFixed className="size-4" aria-hidden="true" />}
            loading={locating}
            onClick={useMyLocation}
          >
            I’m there now
          </Button>
        </div>
        {mapError && (
          <p role="alert" className="mt-2 text-sm text-alert">
            {mapError}
          </p>
        )}
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Size
        <select
          value={radiusM}
          onChange={(e) => setRadiusM(Number(e.target.value))}
          className="min-h-11 rounded-ctl border border-line-strong bg-deep px-3 text-base font-normal text-white"
        >
          {SIZES.map((s) => (
            <option key={s.radiusM} value={s.radiusM}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-silver">Everyone in the circle can see this place and who added it.</p>
      {add.isError && <Notice tone="error">{describeError(add.error)}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" loading={add.isPending}>
          Save place
        </Button>
        <Button variant="ghost" onClick={onDone} disabled={add.isPending}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
