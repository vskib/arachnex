import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { LocalNotifications } from '@capacitor/local-notifications'

export interface AppUpdate {
  version: string
  downloadUrl: string
}

const DISMISSED_KEY = 'arx-dismissed-app-version'
const NOTIFIED_KEY = 'arx-notified-app-version'
const UPDATE_URL =
  import.meta.env.VITE_APP_UPDATE_URL ??
  'https://raw.githubusercontent.com/vskib/arachnex/main/public/app-version.json'

function versionParts(version: string): number[] {
  return version
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0))
}

export function isNewerVersion(latest: string, current: string): boolean {
  const newest = versionParts(latest)
  const installed = versionParts(current)
  const length = Math.max(newest.length, installed.length)

  for (let index = 0; index < length; index += 1) {
    const difference = (newest[index] ?? 0) - (installed[index] ?? 0)
    if (difference !== 0) return difference > 0
  }
  return false
}

export async function checkNativeAppUpdate(): Promise<AppUpdate | null> {
  if (!Capacitor.isNativePlatform()) return null

  try {
    const [{ build, version }, response] = await Promise.all([
      App.getInfo(),
      fetch(UPDATE_URL, { cache: 'no-store', signal: AbortSignal.timeout(10_000) }),
    ])
    if (!response.ok) throw new Error(`Update check returned ${response.status}`)

    const update = (await response.json()) as Partial<AppUpdate>
    const latest = typeof update.version === 'string' ? update.version.trim() : ''
    const downloadUrl =
      typeof update.downloadUrl === 'string' ? update.downloadUrl.trim() : ''

    if (!latest || !downloadUrl || !/^https:\/\//.test(downloadUrl)) return null
    if (!isNewerVersion(latest, version || build)) return null
    if (localStorage.getItem(DISMISSED_KEY) === latest) return null

    return { version: latest, downloadUrl }
  } catch (error) {
    console.error('[app-update] check failed', error)
    return null
  }
}

export function dismissAppUpdate(version: string): void {
  localStorage.setItem(DISMISSED_KEY, version)
}

function notificationId(version: string): number {
  let hash = 0
  for (const character of version) {
    hash = ((hash << 5) - hash + character.charCodeAt(0)) | 0
  }
  return Math.abs(hash) || 1
}

/** Raises one Android system notification for a newly available app version. */
export async function notifyNativeAppUpdate(update: AppUpdate): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  if (localStorage.getItem(NOTIFIED_KEY) === update.version) return false

  let permission = await LocalNotifications.checkPermissions()
  if (permission.display !== 'granted') {
    permission = await LocalNotifications.requestPermissions()
  }
  if (permission.display !== 'granted') return false

  await LocalNotifications.createChannel({
    id: 'app-updates',
    name: 'App updates',
    description: 'Notifications when a new ARACHNEX app version is available',
    importance: 5,
    vibration: true,
  })
  await LocalNotifications.schedule({
    notifications: [{
      id: notificationId(update.version),
      title: 'ARACHNEX update available',
      body: `Version ${update.version} is ready to download.`,
      channelId: 'app-updates',
      extra: { downloadUrl: update.downloadUrl },
      smallIcon: 'ic_notification',
    }],
  })
  localStorage.setItem(NOTIFIED_KEY, update.version)
  return true
}

/** Opens the update download when the Android update notification is tapped. */
export function onNativeAppUpdateTap(): () => void {
  if (!Capacitor.isNativePlatform()) return () => {}

  let active = true
  void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    if (!active) return
    const downloadUrl = (event.notification.extra?.downloadUrl as unknown)
    if (typeof downloadUrl === 'string' && /^https:\/\//.test(downloadUrl)) {
      window.location.assign(downloadUrl)
    }
  }).then((listener) => {
    if (!active) void listener.remove()
  })

  return () => {
    active = false
  }
}

