import { connectNativePush, disconnectNativePush, isNative, nativePushAvailable } from './nativePush'
import { getSupabase } from './supabase'

/**
 * Web Push: alerts that arrive while ARACHNEX is closed. The browser gives
 * this device an address at its maker's push service; the database keeps it
 * and the "push" Edge Function sends to it (README, "Push notifications").
 *
 * A device belongs to whoever is signed in on it now. Signing out drops the
 * address, so the next person never sees the last one's alerts.
 */
const PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

/** False if push isn't set up, or this browser doesn't have it. */
export const pushAvailable = () =>
  isNative() ? nativePushAvailable() : Boolean(PUBLIC_KEY) && 'serviceWorker' in navigator && 'PushManager' in window

const within = <T>(ms: number, work: PromiseLike<T>): Promise<T> =>
  Promise.race([work, new Promise<never>((_, fail) => setTimeout(() => fail(new Error('Timed out')), ms))])

/** base64url to bytes */
function decode(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

function isCurrent(subscription: PushSubscription, key: Uint8Array): boolean {
  const used = subscription.options.applicationServerKey
  if (!used) return false
  const bytes = new Uint8Array(used)
  return bytes.length === key.length && bytes.every((b, i) => b === key[i])
}

/** Gets this device's address and saves it for the signed-in person. Needs notification permission. */
export async function connectPush(): Promise<void> {
  if (!pushAvailable()) return
  if (isNative()) return connectNativePush()
  const key = decode(PUBLIC_KEY!)
  let subscription: PushSubscription | null
  try {
    const { pushManager } = await within(10_000, navigator.serviceWorker.ready)
    subscription = await pushManager.getSubscription()
    if (subscription && !isCurrent(subscription, key)) {
      await subscription.unsubscribe() // made with an older key: nothing would arrive
      subscription = null
    }
    subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  } catch (err) {
    console.error('[push] could not subscribe', err)
    throw new Error('This browser couldn’t set up alerts for when ARACHNEX is closed. Reload and try again.')
  }
  const { endpoint, keys } = subscription.toJSON()
  const { error } = await getSupabase().rpc('save_push_subscription', {
    p_endpoint: endpoint ?? '',
    p_p256dh: keys?.p256dh ?? '',
    p_auth: keys?.auth ?? '',
  })
  if (error) throw error
}

/**
 * Stops push on this device. Never throws, and works offline: once the
 * browser drops the address, the server learns it's gone when it next sends.
 */
export async function disconnectPush(): Promise<void> {
  try {
    if (isNative()) return await disconnectNativePush()
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager.getSubscription()
    if (!subscription) return
    await Promise.allSettled([
      within(3000, getSupabase().rpc('delete_push_subscription', { p_endpoint: subscription.endpoint })),
      subscription.unsubscribe(),
    ])
  } catch (err) {
    console.error('[push] could not unsubscribe', err)
  }
}
