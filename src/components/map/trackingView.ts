import {
  CircleOff,
  CloudOff,
  LoaderCircle,
  LocateFixed,
  LocateOff,
  MapPinOff,
  MonitorPause,
  Pause,
  Radio,
  ShieldAlert,
} from '@/components/ui/icons'
import { Capacitor } from '@capacitor/core'
import type { SharingMode } from '@/types/database'
import type { TrackingStatus as Status } from '@/types/location'
import { formatRelativeTime } from '@/utils/formatting'

export type TrackingView = { icon: typeof Radio; label: string; tone: 'live' | 'warn' | 'quiet' | 'alert'; detail?: string }

/** What this device is doing, in words. Exported for tests. */
export function describeTracking(
  status: Status,
  modes: SharingMode[],
  lastSentAt: number | null,
  now: Date,
  message: string | null,
): TrackingView {
  const sharing = modes.includes('on')
  if (!sharing) {
    return modes.includes('paused')
      ? { icon: Pause, label: 'Sharing paused', tone: 'quiet', detail: 'Your circles can’t see your location.' }
      : { icon: CircleOff, label: 'Not sharing', tone: 'quiet', detail: 'Your circles can’t see your location.' }
  }
  switch (status) {
    case 'active':
      return {
        icon: Radio,
        label: 'Sharing active',
        tone: lastSentAt ? 'live' : 'quiet',
        detail: lastSentAt ? `Updated ${formatRelativeTime(new Date(lastSentAt), now)}` : 'Waiting to send',
      }
    case 'updating':
      return { icon: LoaderCircle, label: 'Updating…', tone: lastSentAt ? 'live' : 'quiet' }
    case 'acquiring':
      return { icon: LocateFixed, label: 'Finding your location…', tone: 'quiet' }
    case 'background':
      return {
        icon: MonitorPause,
        label: 'Background updates limited',
        tone: 'warn',
        detail: 'Your phone may pause location while ARACHNEX isn’t on screen.',
      }
    case 'offline':
      return { icon: CloudOff, label: 'Offline', tone: 'warn', detail: 'Your latest location will be sent when you reconnect.' }
    case 'unavailable':
      return { icon: LocateOff, label: 'Location unavailable', tone: 'warn', detail: message ?? undefined }
    case 'permission-required':
      return { icon: ShieldAlert, label: 'Permission required', tone: 'alert', detail: 'Allow location so your circle can see you.' }
    case 'denied':
      return {
        icon: MapPinOff,
        label: 'Location blocked',
        tone: 'alert',
        detail: Capacitor.isNativePlatform()
          ? 'Allow location for ARACHNEX in your phone’s app settings, then try again.'
          : 'Allow location for this site in your browser settings, then try again.',
      }
    case 'unsupported':
      return { icon: MapPinOff, label: 'Not supported', tone: 'alert', detail: 'This browser can’t share location.' }
    case 'idle':
      return { icon: LoaderCircle, label: 'Starting…', tone: 'quiet' }
  }
}

