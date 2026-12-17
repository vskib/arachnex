import { beforeEach, describe, expect, it, vi } from 'vitest'

const { start, stop, post, native, stored } = vi.hoisted(() => ({
  stored: { value: null as unknown },
  start: vi.fn(),
  stop: vi.fn(),
  post: vi.fn(),
  native: { on: true },
}))
vi.mock('@capgo/background-geolocation', () => ({ BackgroundGeolocation: { start, stop } }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => native.on, getPlatform: () => (native.on ? 'android' : 'web') },
  CapacitorHttp: { post },
}))
vi.mock('./supabase', () => ({
  supabaseConnection: () => ({ url: 'https://x.supabase.co', anonKey: 'anon' }),
  readStoredSession: () => stored.value,
  writeStoredSession: (s: unknown) => {
    stored.value = s
  },
}))

import { createBackgroundGeolocation, mustSendNatively, postWhileHidden, reloadAfterLongBackground } from './backgroundLocation'

let visibility: DocumentVisibilityState = 'visible'
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
const show = (state: DocumentVisibilityState) => {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}
const settle = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  vi.resetAllMocks()
  start.mockResolvedValue(undefined)
  stop.mockResolvedValue(undefined)
  native.on = true
  visibility = 'visible'
})

describe('createBackgroundGeolocation', () => {
  const geo = createBackgroundGeolocation({ getCurrentPosition: vi.fn() })
  const emit = (location: unknown, error?: unknown) => start.mock.calls.at(-1)![1](location, error)

  it('starts the native service with a notification and a battery-friendly interval', async () => {
    const id = geo.watchPosition(vi.fn())
    await settle()
    expect(start).toHaveBeenCalledWith(
      expect.objectContaining({ backgroundMessage: expect.any(String), distanceFilter: 0, minIntervalMs: 20_000 }),
      expect.any(Function),
    )
    expect(start.mock.calls[0]![0]).not.toHaveProperty('url')
    geo.clearWatch(id)
  })

  it('hands over fixes in the browser’s shape', async () => {
    const onFix = vi.fn()
    const id = geo.watchPosition(onFix)
    await settle()
    emit({ latitude: 13.6, longitude: 123.2, accuracy: 12, altitude: null, altitudeAccuracy: null, bearing: 90, speed: 2, time: 1000 })
    expect(onFix).toHaveBeenCalledWith(
      expect.objectContaining({ timestamp: 1000, coords: expect.objectContaining({ latitude: 13.6, accuracy: 12, heading: 90, speed: 2 }) }),
    )
    geo.clearWatch(id)
  })

  it('reports a refused permission as the browser would', async () => {
    const onError = vi.fn()
    const id = geo.watchPosition(vi.fn(), onError)
    await settle()
    emit(undefined, { code: 'NOT_AUTHORIZED' })
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 1 }))
    geo.clearWatch(id)
  })

  it('stops the service, and its notification, when the watch is cleared', async () => {
    const id = geo.watchPosition(vi.fn())
    await settle()
    geo.clearWatch(id)
    await settle()
    expect(stop).toHaveBeenCalled()
  })

  it('ignores a fix that arrives after the watch was cleared', async () => {
    const onFix = vi.fn()
    const id = geo.watchPosition(onFix)
    await settle()
    geo.clearWatch(id)
    emit({ latitude: 1, longitude: 1, accuracy: 5, time: 1 })
    expect(onFix).not.toHaveBeenCalled()
  })

  it('waits until the app is on screen: Android won’t start the service from the background', async () => {
    visibility = 'hidden'
    const id = geo.watchPosition(vi.fn())
    await settle()
    expect(start).not.toHaveBeenCalled()
    show('visible')
    await settle()
    expect(start).toHaveBeenCalledTimes(1)
    geo.clearWatch(id)
  })

  it('never starts if the watch is cleared before the app is on screen', async () => {
    visibility = 'hidden'
    geo.clearWatch(geo.watchPosition(vi.fn()))
    show('visible')
    await settle()
    expect(start).not.toHaveBeenCalled()
  })
})

describe('postWhileHidden', () => {
  const session = (expiresIn: number, refresh = 'r1') => ({
    access_token: 'a1',
    refresh_token: refresh,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
  })
  const ok = (data: unknown) => ({ status: 200, data, headers: {} })

  it('posts with the saved session when it’s still good', async () => {
    stored.value = session(3600)
    post.mockResolvedValue(ok({ accepted: true }))
    expect(await postWhileHidden('submit_location', { p: 1 })).toEqual({ accepted: true })
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://x.supabase.co/rest/v1/rpc/submit_location',
        data: { p: 1 },
        headers: expect.objectContaining({ apikey: 'anon', Authorization: 'Bearer a1' }),
      }),
    )
  })

  it('renews an expired session first, and saves it for supabase-js', async () => {
    stored.value = session(-10)
    post
      .mockResolvedValueOnce(ok({ access_token: 'a2', refresh_token: 'r2', expires_in: 3600 }))
      .mockResolvedValueOnce(ok({ accepted: true }))
    await postWhileHidden('submit_location', {})
    expect(stored.value).toMatchObject({ access_token: 'a2', refresh_token: 'r2', expires_at: expect.any(Number) })
    expect(post.mock.calls[1]![0].headers.Authorization).toBe('Bearer a2')
  })

  it('doesn’t bring a session back if it was signed out during the renewal', async () => {
    stored.value = session(-10)
    post.mockImplementationOnce(async () => {
      stored.value = null
      return ok({ access_token: 'a2', refresh_token: 'r2', expires_in: 3600 })
    })
    await expect(postWhileHidden('submit_location', {})).rejects.toMatchObject({ message: 'Not signed in' })
    expect(stored.value).toBeNull()
  })

  it('sends nothing when signed out', async () => {
    stored.value = null
    await expect(postWhileHidden('submit_location', {})).rejects.toMatchObject({ message: 'Not signed in' })
    expect(post).not.toHaveBeenCalled()
  })

  it('throws what the server said', async () => {
    stored.value = session(3600)
    post.mockResolvedValue({ status: 400, data: { code: 'AX422', message: 'Clock is wrong' }, headers: {} })
    await expect(postWhileHidden('submit_location', {})).rejects.toEqual({ code: 'AX422', message: 'Clock is wrong' })
  })

  it('words a dropped connection so the tracker sees it as offline', async () => {
    stored.value = session(3600)
    post.mockRejectedValue(new Error('timeout'))
    await expect(postWhileHidden('submit_location', {})).rejects.toMatchObject({ message: expect.stringMatching(/fetch/i) })
  })
})

describe('reloadAfterLongBackground', () => {
  const away = async (minutes: number) => {
    const reload = vi.fn()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    const unwatch = reloadAfterLongBackground(reload)
    show('hidden')
    clock.mockReturnValue(1_000_000 + minutes * 60_000)
    show('visible')
    clock.mockRestore()
    await settle()
    unwatch()
    return reload
  }

  it('reloads on return from a long time off screen, after stopping the service', async () => {
    const reload = await away(6)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalled()
  })

  it('leaves a quick switch to another app alone', async () => {
    expect(await away(2)).not.toHaveBeenCalled()
  })
})

describe('mustSendNatively', () => {
  it.each([
    ['hidden', true, true],
    ['visible', true, false],
    ['hidden', false, false],
  ] as const)('%s, native %s: %s', (state, isNative, expected) => {
    visibility = state
    native.on = isNative
    expect(mustSendNatively()).toBe(expected)
  })
})
