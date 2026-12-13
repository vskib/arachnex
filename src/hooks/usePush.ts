import { useEffect } from 'react'
import { useAuth } from './useAuth'
import { deviceNotificationState } from '@/services/notification'
import { connectPush } from '@/services/push'

/**
 * Mounted once in the signed-in layout. Browsers change a device's push
 * address now and then, and people switch accounts, so it's saved again each
 * time the app opens.
 */
export function usePushRuntime() {
  const userId = useAuth().user?.id

  useEffect(() => {
    if (!userId) return
    const connect = () => {
      if (deviceNotificationState() !== 'on' || !navigator.onLine) return
      connectPush().catch((err: unknown) => console.error('[push] not connected', err))
    }
    connect()
    window.addEventListener('online', connect)
    return () => window.removeEventListener('online', connect)
  }, [userId])
}
