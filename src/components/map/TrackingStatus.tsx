import { Link } from 'react-router'
import { useTrackingStore } from '@/stores/trackingStore'
import { startTracking } from '@/services/location'
import type { SharingMode } from '@/types/database'
import { describeTracking, type TrackingView } from './trackingView'

const TONE: Record<TrackingView['tone'], string> = {
  live: 'border-cyan/50 text-cyan',
  warn: 'border-silver/40 text-white',
  quiet: 'border-line-strong text-silver',
  alert: 'border-alert/60 text-white',
}

interface TrackingStatusProps {
  modes: SharingMode[]
  now: Date
  /** Compact = one line (mobile header, sidebar). */
  compact?: boolean
  /** With compact: icon only, label for screen readers. */
  iconOnly?: boolean
}

export function TrackingStatus({ modes, now, compact = false, iconOnly = false }: TrackingStatusProps) {
  const { status, lastSentAt, message } = useTrackingStore()
  const view = describeTracking(status, modes, lastSentAt, now, message)
  const Icon = view.icon
  const needsAction = modes.includes('on') && (status === 'permission-required' || status === 'denied')

  if (compact) {
    return (
      <span role="status" className={`inline-flex items-center gap-1.5 text-xs ${TONE[view.tone].split(' ')[1]}`}>
        <Icon className={`size-3.5 shrink-0 ${status === 'updating' ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span className={iconOnly ? 'sr-only' : ''}>{view.label}</span>
      </span>
    )
  }

  return (
    <div
      role="status"
      className={`pointer-events-auto max-w-xs rounded-panel border bg-abyss/90 px-3 py-2 backdrop-blur ${TONE[view.tone]}`}
    >
      <p className="flex items-center gap-2 text-sm font-medium">
        <Icon className={`size-4 shrink-0 ${status === 'updating' ? 'animate-spin' : ''}`} aria-hidden="true" />
        {view.label}
      </p>
      {view.detail && <p className="mt-0.5 text-xs text-silver">{view.detail}</p>}
      {needsAction && (
        <button
          type="button"
          onClick={() => startTracking()}
          className="mt-2 min-h-9 rounded-ctl bg-signal px-3 text-sm font-medium text-white hover:bg-signal-hover"
        >
          {status === 'denied' ? 'Try again' : 'Allow location'}
        </button>
      )}
      {!modes.includes('on') && (
        <Link to="/circle" className="mt-1 inline-block text-xs text-cyan hover:underline">
          Sharing settings
        </Link>
      )}
    </div>
  )
}
