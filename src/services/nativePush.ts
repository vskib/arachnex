import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { getSupabase } from './supabase'

/**
 * The same alerts in the Android app, through Firebase. Android itself shows
 * them, also while ARACHNEX is closed. The phone's token is stored like a
 * browser's push address (migration 0016).
 */
const TOKEN_KEY = 'arx-push-token'

export const isNative = () => Capacitor.isNativePlatform()

/**
 * Whether this build has Firebase's settings (android/app/google-services.json).
 * Without them, asking for a token crashes the app.
 */
export const nativePushAvailable = () => isNative() && import.meta.env.VITE_ANDROID_PUSH === 'on'

/** Asks Android, with its own prompt if `ask` is set and it may still be shown. */
export async function nativePermission(ask = false): Promise<NotificationPermission> {
  let { receive } = await PushNotifications.checkPermissions()
  if (ask && receive !== 'granted') receive = (await PushNotifications.requestPermissions()).receive
  return receive === 'granted' || receive === 'denied' ? receive : 'default'
}

async function requestToken(): Promise<string> {
  let settle: { resolve: (token: string) => void; reject: (err: Error) => void }
  const token = new Promise<string>((resolve, reject) => (settle = { resolve, reject }))
  const timer = setTimeout(() => settle.reject(new Error('Timed out')), 20_000)
  const listeners = await Promise.all([
    PushNotifications.addListener('registration', (t) => settle.resolve(t.value)),
    PushNotifications.addListener('registrationError', (e) => settle.reject(new Error(e.error))),
  ])
  try {
    const [value] = await Promise.all([token, PushNotifications.register()])
    return value
  } finally {
    clearTimeout(timer)
    await Promise.all(listeners.map((l) => l.remove()))
  }
}

export async function connectNativePush(): Promise<void> {
  if (!nativePushAvailable()) return
  let token: string
  try {
    // The Edge Function sends to this channel by name. 5: sound and pop-up.
    await PushNotifications.createChannel({
      id: 'alerts',
      name: 'SOS, threads and arrivals',
      description: 'Alerts from your circles',
      importance: 5,
      vibration: true,
    })
    token = await requestToken()
  } catch (err) {
    console.error('[push] no token', err)
    throw new Error('This phone couldn’t set up alerts for when ARACHNEX is closed. Check your connection and try again.')
  }
  localStorage.setItem(TOKEN_KEY, token)
  const { error } = await getSupabase().rpc('save_native_push', { p_token: token })
  if (error) throw error
}

/** Never throws. Dropping the token is enough if the server can't be reached. */
export async function disconnectNativePush(): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token || !nativePushAvailable()) return
  localStorage.removeItem(TOKEN_KEY)
  await Promise.allSettled([
    Promise.race([
      getSupabase().rpc('delete_push_subscription', { p_endpoint: `fcm:${token}` }),
      new Promise((done) => setTimeout(done, 3000)),
    ]),
    PushNotifications.unregister(),
  ])
}

/** Calls back with the page a tapped notification leads to. Returns a function that stops it. */
export function onNativePushTap(open: (path: string) => void): () => void {
  if (!nativePushAvailable()) return () => {}
  const listener = PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const { url } = (notification.data ?? {}) as { url?: unknown }
    if (typeof url === 'string' && /^\/(?!\/)/.test(url)) open(url)
  })
  return () => void listener.then((l) => l.remove())
}
