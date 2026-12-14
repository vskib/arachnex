import { isNative, nativePermission, nativePushAvailable } from './nativePush'
import { connectPush, disconnectPush } from './push'
import { getSupabase } from './supabase'
import type { NotificationSettings } from '@/types/activity'

export const DEFAULT_SETTINGS: NotificationSettings = { members: true, checkIns: true, sharing: false, places: true, seenAt: null }

export async function getNotificationSettings(userId: string): Promise<NotificationSettings> {
  const { data, error } = await getSupabase().from('user_settings').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  if (!data) return DEFAULT_SETTINGS
  return {
    members: data.notify_members,
    checkIns: data.notify_check_ins,
    sharing: data.notify_sharing,
    places: data.notify_places ?? true,
    seenAt: data.notifications_seen_at,
  }
}

export async function saveNotificationSettings(userId: string, change: Partial<NotificationSettings>): Promise<void> {
  const { error } = await getSupabase()
    .from('user_settings')
    .upsert(
      {
        user_id: userId,
        ...(change.members !== undefined && { notify_members: change.members }),
        ...(change.checkIns !== undefined && { notify_check_ins: change.checkIns }),
        ...(change.sharing !== undefined && { notify_sharing: change.sharing }),
        ...(change.places !== undefined && { notify_places: change.places }),
        ...(change.seenAt !== undefined && { notifications_seen_at: change.seenAt }),
      },
      { onConflict: 'user_id' },
    )
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Device notifications for SOS alerts, threads and arrivals (opt-in, per
// device). They come two ways: Web Push, which works while ARACHNEX is closed,
// and from the running app, which needs no set-up and is the fallback. Both
// use the same tag and key, so one event is one notification.
// ---------------------------------------------------------------------------
const DEVICE_KEY = 'arx-device-notifications'

export type DeviceNotificationState = 'on' | 'off' | 'blocked' | 'unsupported'

// Android only tells the app when asked, so the last answer is kept.
let androidPermission: NotificationPermission = 'default'

export function deviceNotificationState(): DeviceNotificationState {
  if (isNative()) {
    if (!nativePushAvailable()) return 'unsupported'
    if (androidPermission === 'denied') return 'blocked'
    return androidPermission === 'granted' && localStorage.getItem(DEVICE_KEY) === 'on' ? 'on' : 'off'
  }
  if (!('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && localStorage.getItem(DEVICE_KEY) === 'on' ? 'on' : 'off'
}

/** The same, after asking Android for the current permission. */
export async function readDeviceNotificationState(): Promise<DeviceNotificationState> {
  if (nativePushAvailable()) androidPermission = await nativePermission()
  return deviceNotificationState()
}

export async function setDeviceNotifications(on: boolean): Promise<DeviceNotificationState> {
  if (nativePushAvailable()) androidPermission = await nativePermission(on)
  else if (on && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission()
  if (on) localStorage.setItem(DEVICE_KEY, 'on')
  else localStorage.removeItem(DEVICE_KEY)
  const state = deviceNotificationState()
  if (state === 'on') await connectPush()
  else await disconnectPush()
  return state
}

export interface DeviceNotification {
  title: string
  body: string
  /** One notification is shown per tag; a newer one replaces it. */
  tag: string
  /** Changes when the same tag has something new to say. Must match private.push_message() (migration 0014). */
  key: string
  /** Opened if the app has been closed by the time it's tapped. */
  url: string
}

export async function showDeviceNotification({ title, body, tag, key, url }: DeviceNotification): Promise<void> {
  // In the Android app push does this, and its web view can't.
  if (isNative() || deviceNotificationState() !== 'on') return
  const options = { body, tag, icon: '/icons/icon-192.png', requireInteraction: true, data: { key, url } }
  // Android only allows notifications through the service worker.
  const registration = await navigator.serviceWorker?.getRegistration()
  if (!registration) {
    new Notification(title, options)
    return
  }
  const [shown] = await registration.getNotifications({ tag })
  const shownKey = (shown?.data as { key?: string } | null | undefined)?.key
  if (shown && shownKey === key) return // push got here first
  await registration.showNotification(title, { ...options, renotify: Boolean(shown) } as NotificationOptions)
}
