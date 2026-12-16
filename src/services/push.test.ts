import serviceWorkerCode from '../../public/notification-click.js?raw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = `B${'A'.repeat(86)}`
const OTHER_KEY = `B${'B'.repeat(86)}`
const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const rpc = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ getSupabase: () => ({ rpc }) }))

const unsubscribe = vi.fn(async () => true)
const device = (key: string, endpoint: string) => ({
  endpoint,
  options: { applicationServerKey: bytes(key).buffer },
  unsubscribe,
  toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
})
const pushManager = { getSubscription: vi.fn(), subscribe: vi.fn() }
const registration = { pushManager, getNotifications: vi.fn(), showNotification: vi.fn() }

async function load(key = KEY) {
  vi.resetModules()
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', key)
  return { ...(await import('./push')), ...(await import('./notification')) }
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: vi.fn() })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { ready: Promise.resolve(registration), getRegistration: async () => registration },
  })
  rpc.mockResolvedValue({ error: null })
  pushManager.getSubscription.mockResolvedValue(null)
  pushManager.subscribe.mockResolvedValue(device(KEY, 'new'))
  registration.getNotifications.mockResolvedValue([])
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('push', () => {
  it('turning notifications on saves this device', async () => {
    const { setDeviceNotifications } = await load()
    await expect(setDeviceNotifications(true)).resolves.toBe('on')
    expect(rpc).toHaveBeenCalledWith('save_push_subscription', { p_endpoint: 'new', p_p256dh: 'p', p_auth: 'a' })
  })

  it('reuses the address the browser already has', async () => {
    pushManager.getSubscription.mockResolvedValue(device(KEY, 'old'))
    await (await load()).connectPush()
    expect(pushManager.subscribe).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledWith('save_push_subscription', expect.objectContaining({ p_endpoint: 'old' }))
  })

  it('replaces an address made with an older key', async () => {
    pushManager.getSubscription.mockResolvedValue(device(OTHER_KEY, 'old'))
    await (await load()).connectPush()
    expect(unsubscribe).toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledWith('save_push_subscription', expect.objectContaining({ p_endpoint: 'new' }))
  })

  it('keeps notifications on, and says so, when the browser refuses push', async () => {
    pushManager.subscribe.mockRejectedValue(new DOMException('push service error', 'AbortError'))
    const { setDeviceNotifications, deviceNotificationState } = await load()
    await expect(setDeviceNotifications(true)).rejects.toThrow(/couldn’t set up alerts/)
    expect(deviceNotificationState()).toBe('on')
  })

  it('does nothing when push isn’t set up', async () => {
    const { setDeviceNotifications, pushAvailable } = await load('')
    expect(pushAvailable()).toBe(false)
    await expect(setDeviceNotifications(true)).resolves.toBe('on')
    expect(pushManager.subscribe).not.toHaveBeenCalled()
  })

  it('turning notifications off drops the address even if the server can’t be reached', async () => {
    pushManager.getSubscription.mockResolvedValue(device(KEY, 'old'))
    rpc.mockRejectedValue(new Error('Failed to fetch'))
    await expect((await load()).setDeviceNotifications(false)).resolves.toBe('off')
    expect(unsubscribe).toHaveBeenCalled()
  })
})

describe('one event, one notification', () => {
  const message = { title: 'SOS from Ana', body: 'Family', tag: 'sos-1', key: 'sos', url: '/sos' }

  it('the app stays quiet if push got there first', async () => {
    const { showDeviceNotification } = await load()
    localStorage.setItem('arx-device-notifications', 'on')
    registration.getNotifications.mockResolvedValue([{ data: { key: 'sos' } }])
    await showDeviceNotification(message)
    expect(registration.showNotification).not.toHaveBeenCalled()
    registration.getNotifications.mockResolvedValue([{ data: { key: 'older' } }])
    await showDeviceNotification(message)
    expect(registration.showNotification).toHaveBeenCalledWith('SOS from Ana', expect.objectContaining({ renotify: true }))
  })

  /** Runs the real service worker file and delivers a push to it. */
  async function deliver(data: unknown, windows: object[] = []) {
    const handlers: Record<string, (e: object) => void> = {}
    const self = {
      addEventListener: (name: string, fn: (e: object) => void) => (handlers[name] = fn),
      clients: { matchAll: async () => windows },
      registration,
    }
    new Function('self', serviceWorkerCode)(self)
    let done: Promise<unknown> | undefined
    handlers.push!({
      data: { json: () => JSON.parse(data as string) as unknown },
      waitUntil: (p: Promise<unknown>) => (done = p),
    })
    await done
    return registration.showNotification.mock.lastCall as [string, Record<string, unknown>]
  }

  it('push shows its message and remembers where it leads', async () => {
    const [title, options] = await deliver(JSON.stringify(message))
    expect(title).toBe('SOS from Ana')
    expect(options).toMatchObject({ tag: 'sos-1', silent: false, renotify: false, data: { key: 'sos', url: '/sos' } })
  })

  it('push doesn’t buzz for what the app already showed, or while it’s on screen', async () => {
    registration.getNotifications.mockResolvedValue([{ data: { key: 'sos' } }])
    expect((await deliver(JSON.stringify(message)))[1]).toMatchObject({ renotify: false })
    registration.getNotifications.mockResolvedValue([{ data: { key: 'older' } }])
    expect((await deliver(JSON.stringify(message)))[1]).toMatchObject({ renotify: true })
    expect((await deliver(JSON.stringify(message), [{ visibilityState: 'visible' }]))[1]).toMatchObject({ silent: true })
  })

  it('an SOS vibrates hard, but only an SOS and never while the app is on screen', async () => {
    expect((await deliver(JSON.stringify(message)))[1].vibrate).toEqual(expect.arrayContaining([280, 170]))
    expect((await deliver(JSON.stringify({ ...message, tag: 'meetup-1' })))[1]).not.toHaveProperty('vibrate')
    // Chrome throws on a silent notification that has a vibration pattern.
    expect((await deliver(JSON.stringify(message), [{ visibilityState: 'visible' }]))[1]).not.toHaveProperty('vibrate')
  })

  it('always shows something, even for a push it can’t read', async () => {
    expect((await deliver('not json'))[0]).toBe('ARACHNEX')
  })
})
