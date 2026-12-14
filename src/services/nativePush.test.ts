import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const TOKEN = 't'.repeat(140)
const rpc = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ getSupabase: () => ({ rpc }) }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))

type Handler = (event: unknown) => void
const handlers = vi.hoisted(() => new Map<string, (event: unknown) => void>())
const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  createChannel: vi.fn(),
  register: vi.fn(),
  unregister: vi.fn(),
  addListener: vi.fn(),
}))
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: plugin }))

async function load(push = 'on') {
  vi.resetModules()
  vi.stubEnv('VITE_ANDROID_PUSH', push)
  return { ...(await import('./push')), ...(await import('./notification')), ...(await import('./nativePush')) }
}

beforeEach(() => {
  vi.resetAllMocks()
  handlers.clear()
  localStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  rpc.mockResolvedValue({ error: null })
  plugin.checkPermissions.mockResolvedValue({ receive: 'prompt' })
  plugin.requestPermissions.mockResolvedValue({ receive: 'granted' })
  plugin.addListener.mockImplementation(async (name: string, fn: Handler) => {
    handlers.set(name, fn)
    return { remove: async () => handlers.delete(name) }
  })
  plugin.register.mockImplementation(async () => handlers.get('registration')?.({ value: TOKEN }))
})
afterEach(() => vi.unstubAllEnvs())

describe('push in the Android app', () => {
  it('turning notifications on asks Android and saves this phone', async () => {
    const { setDeviceNotifications } = await load()
    await expect(setDeviceNotifications(true)).resolves.toBe('on')
    expect(plugin.createChannel).toHaveBeenCalledWith(expect.objectContaining({ id: 'alerts' }))
    expect(rpc).toHaveBeenCalledWith('save_native_push', { p_token: TOKEN })
    expect(handlers.size).toBe(0)
  })

  it('says so when Android refuses, and never registers', async () => {
    plugin.requestPermissions.mockResolvedValue({ receive: 'denied' })
    await expect((await load()).setDeviceNotifications(true)).resolves.toBe('blocked')
    expect(plugin.register).not.toHaveBeenCalled()
  })

  it('notices when the permission is taken away in the phone’s settings', async () => {
    const { setDeviceNotifications, readDeviceNotificationState } = await load()
    await setDeviceNotifications(true)
    plugin.checkPermissions.mockResolvedValue({ receive: 'denied' })
    await expect(readDeviceNotificationState()).resolves.toBe('blocked')
  })

  it('reports a phone that gets no token', async () => {
    plugin.register.mockImplementation(async () => handlers.get('registrationError')?.({ error: 'no Play services' }))
    await expect((await load()).setDeviceNotifications(true)).rejects.toThrow(/couldn’t set up alerts/)
  })

  it('never touches Firebase in a build without its settings', async () => {
    const { setDeviceNotifications, disconnectPush } = await load('off')
    await expect(setDeviceNotifications(true)).resolves.toBe('unsupported')
    await disconnectPush()
    expect(plugin.register).not.toHaveBeenCalled()
    expect(plugin.unregister).not.toHaveBeenCalled()
  })

  it('signing out drops the token even if the server can’t be reached', async () => {
    const { connectPush, disconnectPush } = await load()
    await connectPush()
    rpc.mockRejectedValue(new Error('Failed to fetch'))
    await disconnectPush()
    expect(rpc).toHaveBeenCalledWith('delete_push_subscription', { p_endpoint: `fcm:${TOKEN}` })
    expect(plugin.unregister).toHaveBeenCalled()
  })

  it('a tapped alert opens its page, and only pages of this app', async () => {
    const open = vi.fn()
    ;(await load()).onNativePushTap(open)
    const tap = handlers.get('pushNotificationActionPerformed')!
    tap({ notification: { data: { url: '/sos' } } })
    tap({ notification: { data: { url: '//evil.example' } } })
    tap({ notification: {} })
    expect(open.mock.calls).toEqual([['/sos']])
  })
})
