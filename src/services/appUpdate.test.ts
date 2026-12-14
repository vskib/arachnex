import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const getInfo = vi.fn()
const checkNotificationPermissions = vi.fn()
const requestNotificationPermissions = vi.fn()
const createNotificationChannel = vi.fn()
const scheduleNotification = vi.fn()

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
}))

vi.mock('@capacitor/app', () => ({
  App: { getInfo },
}))

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: checkNotificationPermissions,
    requestPermissions: requestNotificationPermissions,
    createChannel: createNotificationChannel,
    schedule: scheduleNotification,
    addListener: vi.fn(),
  },
}))

describe('Android app updates', () => {
  beforeEach(() => {
    localStorage.clear()
    getInfo.mockResolvedValue({ build: '1', version: '1.0', id: 'com.arachnex.app', name: 'ARACHNEX' })
    checkNotificationPermissions.mockResolvedValue({ display: 'granted' })
    requestNotificationPermissions.mockResolvedValue({ display: 'granted' })
    createNotificationChannel.mockResolvedValue(undefined)
    scheduleNotification.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('compares semantic versions', async () => {
    const { isNewerVersion } = await import('./appUpdate')
    expect(isNewerVersion('1.1', '1.0')).toBe(true)
    expect(isNewerVersion('1.0.1', '1.0')).toBe(true)
    expect(isNewerVersion('1.0', '1.0')).toBe(false)
  })

  it('returns a newer release and respects dismissal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        version: '1.1',
        downloadUrl: 'https://github.com/vskib/arachnex/releases/latest/download/ARACHNEX.apk',
      }),
    }))

    const { checkNativeAppUpdate, dismissAppUpdate } = await import('./appUpdate')
    expect(await checkNativeAppUpdate()).toMatchObject({ version: '1.1' })

    dismissAppUpdate('1.1')
    expect(await checkNativeAppUpdate()).toBeNull()
  })

  it('schedules one Android update notification per version', async () => {
    const update = {
      version: '1.1',
      downloadUrl: 'https://github.com/vskib/arachnex/releases/latest/download/ARACHNEX.apk',
    }
    const { notifyNativeAppUpdate } = await import('./appUpdate')

    expect(await notifyNativeAppUpdate(update)).toBe(true)
    expect(scheduleNotification).toHaveBeenCalledWith({
      notifications: [expect.objectContaining({
        title: 'ARACHNEX update available',
        body: 'ARACHNEX 1.1 is available. A new update is ready. Download the latest APK for fixes and improvements.',
        channelId: 'app-updates',
      })],
    })

    expect(await notifyNativeAppUpdate(update)).toBe(false)
  })

  it('loads a developer announcement from the app manifest', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        announcement: {
          id: 'announcement-1',
          title: 'ARACHNEX update available',
          message: 'Check the GitHub repository to download the latest APK.',
          url: 'https://github.com/vskib/arachnex/releases/latest',
        },
      }),
    }))

    const { checkDeveloperAnnouncement } = await import('./appUpdate')
    expect(await checkDeveloperAnnouncement()).toEqual({
      id: 'announcement-1',
      title: 'ARACHNEX update available',
      message: 'Check the GitHub repository to download the latest APK.',
      url: 'https://github.com/vskib/arachnex/releases/latest',
    })
  })

  it('schedules one Android notification per developer announcement', async () => {
    const announcement = {
      id: 'announcement-1',
      title: 'ARACHNEX update available',
      message: 'Check the GitHub repository to download the latest APK.',
      url: 'https://github.com/vskib/arachnex/releases/latest',
    }
    const { notifyDeveloperAnnouncement } = await import('./appUpdate')

    expect(await notifyDeveloperAnnouncement(announcement)).toBe(true)
    expect(scheduleNotification).toHaveBeenCalledWith({
      notifications: [expect.objectContaining({
        title: 'ARACHNEX update available',
        channelId: 'developer-announcements',
        extra: { announcementUrl: announcement.url },
      })],
    })
    expect(await notifyDeveloperAnnouncement(announcement)).toBe(false)
  })
})
