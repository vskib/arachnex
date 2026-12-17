import { useEffect, useRef, useState } from 'react'
import { MapPinHouse, X } from '@/components/ui/icons'
import { useNotificationSettings } from '@/hooks/useActivity'
import { useAuth } from '@/hooks/useAuth'
import { useMyCircles } from '@/hooks/useCircle'
import { usePlaceAlerts } from '@/hooks/usePlaces'
import { showDeviceNotification } from '@/services/notification'
import type { PlaceAlert } from '@/types/place'

const SHOW_MS = 10_000

const sentence = (a: PlaceAlert) => `${a.userName} ${a.kind === 'arrived' ? 'arrived at' : 'left'} ${a.placeName}`

/**
 * Mounted once in the signed-in layout. Says when someone else arrives or
 * leaves: on screen while the app is in front, otherwise as a device
 * notification if those are on. What happened before opening is under the bell.
 */
export function PlaceToast() {
  const { user } = useAuth()
  const { data: alerts } = usePlaceAlerts()
  const { data: settings } = useNotificationSettings()
  const { data: circles } = useMyCircles()
  const announced = useRef<Set<string> | null>(null)
  const [shown, setShown] = useState<PlaceAlert | null>(null)
  const wanted = settings?.places

  useEffect(() => {
    if (!alerts || wanted === undefined) return
    const first = announced.current === null
    const known = (announced.current ??= new Set())
    const fresh = alerts.filter((a) => a.userId !== user?.id && !known.has(a.key))
    for (const a of fresh) known.add(a.key)
    if (first || !wanted) return
    if (document.visibilityState === 'visible') {
      if (fresh[0]) setShown(fresh[0])
      return
    }
    for (const a of fresh) {
      const circle = circles?.find((c) => c.id === a.circleId)?.name ?? 'Your circle'
      showDeviceNotification({
        title: sentence(a),
        body: circle,
        tag: `place-${a.circleId}-${a.userId}`,
        key: String(new Date(a.at).getTime()),
        url: '/circle',
      }).catch((err: unknown) => console.error('[places] device notification failed', err))
    }
  }, [alerts, wanted, circles, user?.id])

  useEffect(() => {
    if (!shown) return
    const id = setTimeout(() => setShown(null), SHOW_MS)
    return () => clearTimeout(id)
  }, [shown])

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-3 top-[calc(max(env(safe-area-inset-top),var(--native-safe-top,0px))+4rem)] z-40 flex justify-center"
    >
      {shown && (
        <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-panel border border-cyan/60 bg-deep py-1 pr-1 pl-4 shadow-xl">
          <MapPinHouse className="size-5 shrink-0 text-cyan" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm break-words">{sentence(shown)}</p>
          <button
            type="button"
            onClick={() => setShown(null)}
            aria-label="Dismiss"
            className="grid size-11 shrink-0 place-items-center rounded-ctl text-silver hover:bg-panel hover:text-white"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}
