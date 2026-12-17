import { SkeletonRows } from '@/components/ui/Skeleton'
import { useEffect, useState } from 'react'
import { Notice } from '@/components/ui/Notice'
import { Toggle } from '@/components/ui/Toggle'
import { useNotificationSettings, useSaveNotificationSettings } from '@/hooks/useActivity'
import { describeError } from '@/services/errors'
import { deviceNotificationState, readDeviceNotificationState, setDeviceNotifications } from '@/services/notification'
import { isNative } from '@/services/nativePush'
import { pushAvailable } from '@/services/push'

const WORKS = pushAvailable()
  ? 'Works even when ARACHNEX is closed. A phone that’s off, offline or saving battery may get them late or not at all.'
  : 'Works while ARACHNEX is still running in the background. Phones often suspend it, so don’t rely on this alone.'

const DEVICE_HINT = {
  on: WORKS,
  off: WORKS,
  blocked: isNative()
    ? 'Notifications are blocked. Allow them for ARACHNEX in your phone’s settings first.'
    : 'Notifications are blocked for this site. Allow them in your browser’s site settings first.',
  unsupported: isNative()
    ? 'This version of the app can’t show notifications. SOS alerts only appear while ARACHNEX is open.'
    : 'This browser doesn’t support notifications. On iPhone, add ARACHNEX to your Home Screen first.',
} as const

export function NotificationPreferences() {
  const settings = useNotificationSettings()
  const save = useSaveNotificationSettings()
  const [device, setDevice] = useState(deviceNotificationState)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const s = settings.data

  // Again on return, since the answer may have changed in the phone's settings.
  useEffect(() => {
    const read = () => {
      readDeviceNotificationState().then(setDevice, (err: unknown) => console.error('[push] no permission state', err))
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])

  const busy = save.isPending

  return (
    <section id="notifications" aria-labelledby="notifications-heading" className="mt-10 scroll-mt-6">
      <h2 id="notifications-heading" className="text-xl">
        Notifications
      </h2>
      <p className="mt-1 text-sm text-silver">
        These appear under the bell. SOS alerts and snapped threads always show and can’t be turned off.
      </p>
      {settings.isError && (
        <div className="mt-3">
          <Notice tone="error">Couldn’t load your preferences. {describeError(settings.error)}</Notice>
        </div>
      )}
      {settings.isLoading && <SkeletonRows label="Loading your preferences" rows={4} className="mt-4" />}
      {s && (
        <div className="mt-2 divide-y divide-line border-y border-line">
          <Toggle label="People joining or leaving" checked={s.members} disabled={busy} onChange={(members) => save.mutate({ members })} />
          <Toggle label="Check-ins and safety threads" checked={s.checkIns} disabled={busy} onChange={(checkIns) => save.mutate({ checkIns })} />
          <Toggle label="People arriving at or leaving places" checked={s.places} disabled={busy} onChange={(places) => save.mutate({ places })} />
          <Toggle label="Location sharing changes" checked={s.sharing} disabled={busy} onChange={(sharing) => save.mutate({ sharing })} />
          <Toggle
            label="Show SOS alerts, snapped threads and arrivals as notifications on this device"
            hint={DEVICE_HINT[device]}
            checked={device === 'on'}
            disabled={device === 'blocked' || device === 'unsupported'}
            onChange={(on) => {
              setDeviceError(null)
              setDeviceNotifications(on)
                .then(setDevice)
                .catch((err: unknown) => {
                  // Still on, but only from the running app.
                  setDevice(deviceNotificationState())
                  setDeviceError(describeError(err))
                })
            }}
          />
        </div>
      )}
      {(save.isError || deviceError) && (
        <div className="mt-3">
          <Notice tone="error">{deviceError ?? describeError(save.error)}</Notice>
        </div>
      )}
    </section>
  )
}
