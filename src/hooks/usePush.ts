import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from './useAuth'
import { readDeviceNotificationState } from '@/services/notification'
import { onNativePushTap } from '@/services/nativePush'
import { connectPush } from '@/services/push'

/**
 * Mounted once in the signed-in layout. Browsers change a device's push
 * address now and then, and people switch accounts, so it's saved again each
 * time the app opens.
 */
export function usePushRuntime() {
  const userId = useAuth().user?.id
  const navigate = useNavigate()

  useEffect(() => onNativePushTap((path) => void navigate(path)), [navigate])

  useEffect(() => {
    if (!userId) return
    const connect = () => {
      if (!navigator.onLine) return
      readDeviceNotificationState()
        .then((state) => (state === 'on' ? connectPush() : undefined))
        .catch((err: unknown) => console.error('[push] not connected', err))
    }
    connect()
    window.addEventListener('online', connect)
    return () => window.removeEventListener('online', connect)
  }, [userId])
}
