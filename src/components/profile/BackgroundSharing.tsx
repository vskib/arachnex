import { useEffect, useState } from 'react'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { Toggle } from '@/components/ui/Toggle'
import { useAuth } from '@/hooks/useAuth'
import { backgroundLocationAvailable, openAppSettings } from '@/services/backgroundLocation'
import { useBackgroundSharing } from '@/stores/backgroundSharing'

async function notificationsAllowed(): Promise<boolean> {
  let { display } = await LocalNotifications.checkPermissions()
  if (display !== 'granted') display = (await LocalNotifications.requestPermissions()).display
  return display === 'granted'
}

/** The opt-in for sharing while the Android app isn't on screen. Renders nothing elsewhere. */
export function BackgroundSharing() {
  const userId = useAuth().user?.id
  const on = useBackgroundSharing((s) => Boolean(userId && s.enabled[userId]))
  const set = useBackgroundSharing((s) => s.set)
  const [asking, setAsking] = useState(false)
  const [refused, setRefused] = useState(false)

  // They were sent to settings to allow notifications: finish turning it on when they come back.
  useEffect(() => {
    if (!refused || !userId) return
    const recheck = () => {
      if (document.visibilityState !== 'visible') return
      void LocalNotifications.checkPermissions().then(
        ({ display }) => {
          if (display !== 'granted') return
          setRefused(false)
          set(userId, true)
        },
        () => {},
      )
    }
    document.addEventListener('visibilitychange', recheck)
    return () => document.removeEventListener('visibilitychange', recheck)
  }, [refused, userId, set])

  if (!userId || !backgroundLocationAvailable()) return null

  const turnOn = async () => {
    setAsking(false)
    const ok = await notificationsAllowed().catch(() => false)
    setRefused(!ok)
    if (ok) set(userId, true)
  }

  return (
    <div className="mt-4 rounded-panel border border-line bg-deep px-4">
      <Toggle
        label="Keep sharing when the app is closed"
        hint="Your circles can see you move while you use other apps or your phone is locked."
        checked={on}
        onChange={(next) => {
          setRefused(false)
          if (next) setAsking(true)
          else set(userId, false)
        }}
      />
      {refused && (
        <div className="pb-4">
          <Notice tone="error">
            Allow notifications for ARACHNEX in your phone’s settings, then try again. The notification is how you know your
            location is being shared.
          </Notice>
          <Button variant="secondary" className="mt-3" onClick={openAppSettings}>
            Open settings
          </Button>
        </div>
      )}
      <Dialog open={asking} onClose={() => setAsking(false)} title="Keep sharing when the app is closed?">
        <ul className="list-disc space-y-2 pl-5 text-sm text-silver">
          <li>Only the circles you’re already sharing with will see you.</li>
          <li>Android will show a notification the whole time it’s running.</li>
          <li>It uses more battery.</li>
          <li>It stops when you pause sharing, sign out or swipe ARACHNEX out of your recent apps.</li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={() => void turnOn()}>Turn on</Button>
          <Button variant="ghost" onClick={() => setAsking(false)}>
            Not now
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
