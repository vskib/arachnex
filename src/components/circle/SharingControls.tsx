import { MapPinOff, Pause, Play, Radio } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { useSetSharing } from '@/hooks/useCircle'
import { describeError } from '@/services/errors'
import { startTracking } from '@/services/location'
import type { SharingMode } from '@/types/database'
import { SharingBadge } from './SharingBadge'

const EXPLAIN: Record<SharingMode, string> = {
  on: 'This circle can see your location while ARACHNEX is open on your device.',
  paused: 'Your location is hidden from this circle. Resume whenever you like.',
  off: 'This circle can’t see your location. Nothing is shared until you turn it on.',
}

interface SharingControlsProps {
  circleId: string
  circleName: string
  mode: SharingMode
  /** Tighter layout for the Profile page list. */
  compact?: boolean
  /** No card or heading of its own: it sits under a row that has them. */
  bare?: boolean
  /** My location in this circle is live right now. */
  live?: boolean
}

/** Explicit, per-circle consent: Share / Pause / Stop. */
export function SharingControls({ circleId, circleName, mode, compact = false, bare = false, live = false }: SharingControlsProps) {
  const setSharing = useSetSharing()
  const pending = setSharing.isPending ? setSharing.variables?.mode : undefined
  const change = (next: SharingMode) =>
    setSharing.mutate(
      { circleId, mode: next },
      // Turning sharing on is the explicit action that may show the
      // browser's location prompt; other cases are handled by the runtime.
      { onSuccess: () => next === 'on' && startTracking() },
    )

  const buttons = (
    <div className="flex flex-wrap gap-2">
      {mode !== 'on' && (
        <Button
          icon={mode === 'paused' ? <Play className="size-4" aria-hidden="true" /> : <Radio className="size-4" aria-hidden="true" />}
          loading={pending === 'on'}
          disabled={setSharing.isPending}
          onClick={() => change('on')}
          aria-label={`${mode === 'paused' ? 'Resume' : 'Share my location'} with ${circleName}`}
        >
          {mode === 'paused' ? 'Resume' : 'Share my location'}
        </Button>
      )}
      {mode === 'on' && (
        <Button
          variant="secondary"
          icon={<Pause className="size-4" aria-hidden="true" />}
          loading={pending === 'paused'}
          disabled={setSharing.isPending}
          onClick={() => change('paused')}
          aria-label={`Pause sharing with ${circleName}`}
        >
          Pause
        </Button>
      )}
      {mode !== 'off' && (
        <Button
          variant="ghost"
          icon={<MapPinOff className="size-4" aria-hidden="true" />}
          loading={pending === 'off'}
          disabled={setSharing.isPending}
          onClick={() => change('off')}
          aria-label={`Stop sharing with ${circleName}`}
        >
          Stop sharing
        </Button>
      )}
    </div>
  )

  if (compact) {
    return (
      <div className="py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="truncate text-white">{circleName}</p>
            <SharingBadge mode={mode} />
          </div>
          {buttons}
        </div>
        {setSharing.isError && (
          <div className="mt-3">
            <Notice tone="error">{describeError(setSharing.error)}</Notice>
          </div>
        )}
      </div>
    )
  }

  if (bare) {
    return (
      <div className="p-4">
        <p className="text-sm text-silver">{EXPLAIN[mode]}</p>
        <div className="mt-4">{buttons}</div>
        {setSharing.isError && (
          <div className="mt-3">
            <Notice tone="error">{describeError(setSharing.error)}</Notice>
          </div>
        )}
      </div>
    )
  }

  return (
    <section aria-labelledby="sharing-heading" className="rounded-panel border border-line bg-deep p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="sharing-heading" className="font-sans text-base font-semibold">
          Your location in this circle
        </h2>
        <SharingBadge mode={mode} live={live} />
      </div>
      <p className="mt-2 text-sm text-silver">{EXPLAIN[mode]}</p>
      <div className="mt-4">{buttons}</div>
      {setSharing.isError && (
        <div className="mt-3">
          <Notice tone="error">{describeError(setSharing.error)}</Notice>
        </div>
      )}
    </section>
  )
}
