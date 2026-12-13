import { useState } from 'react'
import { Notice } from '@/components/ui/Notice'
import { Toggle } from '@/components/ui/Toggle'
import { useNotificationSettings, useSaveNotificationSettings } from '@/hooks/useActivity'
import { describeError } from '@/services/errors'
import { deviceNotificationState, setDeviceNotifications } from '@/services/notification'

const DEVICE_HINT = {
  on: 'Works while ARACHNEX is still running in the background. Phones often suspend it, so don’t rely on this alone.',
  off: 'Works while ARACHNEX is still running in the background. Phones often suspend it, so don’t rely on this alone.',
  blocked: 'Notifications are blocked for this site. Allow them in your browser’s site settings first.',
  unsupported: 'This browser doesn’t support notifications. On iPhone, add ARACHNEX to your Home Screen first.',
} as const

export function NotificationPreferences() {
  const settings = useNotificationSettings()
  const save = useSaveNotificationSettings()
  const [device, setDevice] = useState(deviceNotificationState)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const s = settings.data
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
                .catch((err: unknown) => setDeviceError(describeError(err)))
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
