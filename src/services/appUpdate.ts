import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { LocalNotifications } from '@capacitor/local-notifications'

export interface AppUpdate {
  version: string
  downloadUrl: string
}

export interface DeveloperAnnouncement {
  id: string
  title: string
  message: string
  url: string
}

const DISMISSED_KEY = 'arx-dismissed-app-version'
const NOTIFIED_KEY = 'arx-notified-app-version'
const ANNOUNCEMENT_READ_KEY = 'arx-read-developer-announcement'
const ANNOUNCEMENT_NOTIFIED_KEY = 'arx-notified-developer-announcement'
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

export async function checkDeveloperAnnouncement(): Promise<DeveloperAnnouncement | null> {
  try {
    const response = await fetch(UPDATE_URL, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw new Error(`Announcement check returned ${response.status}`)
    const manifest = await response.json() as { announcement?: Partial<DeveloperAnnouncement> }
    const announcement = manifest.announcement
    if (!announcement) return null

    const id = typeof announcement.id === 'string' ? announcement.id.trim() : ''
    const title = typeof announcement.title === 'string' ? announcement.title.trim() : ''
    const message = typeof announcement.message === 'string' ? announcement.message.trim() : ''
    const url = typeof announcement.url === 'string' ? announcement.url.trim() : ''
    if (!id || !title || !message || !/^https:\/\//.test(url)) return null
    return { id, title, message, url }
  } catch (error) {
    console.error('[developer-announcement] check failed', error)
    return null
  }
}

export function isDeveloperAnnouncementRead(id: string): boolean {
  return localStorage.getItem(ANNOUNCEMENT_READ_KEY) === id
}

export function markDeveloperAnnouncementRead(id: string): void {
  localStorage.setItem(ANNOUNCEMENT_READ_KEY, id)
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
      body: `ARACHNEX ${update.version} is available. A new update is ready. Download the latest APK for fixes and improvements.`,
      channelId: 'app-updates',
      extra: { downloadUrl: update.downloadUrl },
      smallIcon: 'ic_notification',
    }],
  })
  localStorage.setItem(NOTIFIED_KEY, update.version)
  return true
}

/** Raises one Android system notification for a developer announcement. */
export async function notifyDeveloperAnnouncement(announcement: DeveloperAnnouncement): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  if (localStorage.getItem(ANNOUNCEMENT_NOTIFIED_KEY) === announcement.id) return false

  let permission = await LocalNotifications.checkPermissions()
  if (permission.display !== 'granted') {
    permission = await LocalNotifications.requestPermissions()
  }
  if (permission.display !== 'granted') return false

  await LocalNotifications.createChannel({
    id: 'developer-announcements',
    name: 'Developer announcements',
    description: 'Important announcements from the ARACHNEX developer',
    importance: 5,
    vibration: true,
  })
  await LocalNotifications.schedule({
    notifications: [{
      id: notificationId(`announcement-${announcement.id}`),
      title: announcement.title,
      body: announcement.message,
      channelId: 'developer-announcements',
      extra: { announcementUrl: announcement.url },
      smallIcon: 'ic_notification',
    }],
  })
  localStorage.setItem(ANNOUNCEMENT_NOTIFIED_KEY, announcement.id)
  return true
}

/** Opens the update download when the Android update notification is tapped. */
export function onNativeAppUpdateTap(): () => void {
  if (!Capacitor.isNativePlatform()) return () => {}

  let active = true
  void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    if (!active) return
    const downloadUrl = (event.notification.extra?.downloadUrl as unknown)
    const announcementUrl = (event.notification.extra?.announcementUrl as unknown)
    if (typeof downloadUrl === 'string' && /^https:\/\//.test(downloadUrl)) {
      window.location.assign(downloadUrl)
    } else if (typeof announcementUrl === 'string' && /^https:\/\//.test(announcementUrl)) {
      window.location.assign(announcementUrl)
    }
  }).then((listener) => {
    if (!active) void listener.remove()
  })

  return () => {
    active = false
  }
}

