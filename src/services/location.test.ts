import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocationTracker, mergeLocation, type TrackerState } from './location'
import type { Fix, MemberLocation, SubmitResult } from '@/types/location'

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------
class FakeGeolocation {
  success: PositionCallback | null = null
  error: PositionErrorCallback | null = null
  oneShot: PositionCallback[] = []
  cleared = false
  watchPosition = (s: PositionCallback, e?: PositionErrorCallback | null) => {
    this.success = s
    this.error = e ?? null
    return 1
  }
  clearWatch = () => {
    this.cleared = true
  }
  getCurrentPosition = (s: PositionCallback) => {
    this.oneShot.push(s)
  }
}

let clock = 1_000_000
const pos = (lat: number, lng: number, accuracy = 10): GeolocationPosition =>
  ({
    coords: { latitude: lat, longitude: lng, accuracy, speed: null, heading: null },
    timestamp: clock,
  }) as unknown as GeolocationPosition

function setup(submitImpl?: (fix: Fix) => Promise<SubmitResult>) {
  const geo = new FakeGeolocation()
  const target = new EventTarget()
  const doc = new EventTarget()
  const env = { online: true, visible: true }
  const states: TrackerState[] = []
  const submit = vi.fn(submitImpl ?? (async () => ({ accepted: true, circles: 1 }) as SubmitResult))
  const tracker = new LocationTracker({
    geolocation: geo as unknown as Geolocation,
    submit,
    onChange: (s) => states.push(s),
    now: () => clock,
    isOnline: () => env.online,
    isVisible: () => env.visible,
    target: target as unknown as Window,
    doc: doc as unknown as Document,
  })
  const last = () => states[states.length - 1]!
  return { geo, target, doc, env, submit, tracker, last }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('LocationTracker', () => {
  beforeEach(() => {
    clock = 1_000_000
  })
  afterEach(() => vi.useRealTimers())

  it('reports unsupported browsers instead of failing', () => {
    const states: TrackerState[] = []
    const t = new LocationTracker({ geolocation: undefined, submit: vi.fn(), onChange: (s) => states.push(s) })
    t.start()
    expect(states.at(-1)?.status).toBe('unsupported')
  })

  it('keeps a move made right after a send, and sends the newest one when the interval is over', async () => {
    vi.useFakeTimers()
    const { geo, tracker, submit } = setup()
    tracker.start()
    geo.success!(pos(14.55, 121.02))
    await vi.advanceTimersByTimeAsync(0)
    expect(submit).toHaveBeenCalledTimes(1)

    // Two moves within 10 s, then the phone stops and GPS goes quiet.
    clock += 4_000
    geo.success!(pos(14.56, 121.03))
    clock += 1_000
    geo.success!(pos(14.561, 121.031))
    await vi.advanceTimersByTimeAsync(0)
    expect(submit).toHaveBeenCalledTimes(1)

    clock += 5_000
    await vi.advanceTimersByTimeAsync(6_000)
    expect(submit).toHaveBeenCalledTimes(2)
    expect(submit.mock.calls[1]![0].latitude).toBe(14.561)
    tracker.stop()
  })

  it('does not schedule a send for GPS jitter right after a send', async () => {
    vi.useFakeTimers()
    const { geo, tracker, submit } = setup()
    tracker.start()
    geo.success!(pos(14.55, 121.02))
    await vi.advanceTimersByTimeAsync(0)
    clock += 4_000
    geo.success!(pos(14.55002, 121.02))
    clock += 10_000
    await vi.advanceTimersByTimeAsync(15_000)
    expect(submit).toHaveBeenCalledTimes(1)
    tracker.stop()
  })

  it('is "acquiring" until a real fix arrives, then sends it', async () => {
    const { geo, tracker, submit, last } = setup()
    tracker.start()
    expect(last().status).toBe('acquiring')
    expect(submit).not.toHaveBeenCalled()

    geo.success!(pos(14.55, 121.02))
    await flush()
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0]![0]).toMatchObject({ latitude: 14.55, longitude: 121.02 })
    expect(last()).toMatchObject({ status: 'active', lastSentAt: clock })
  })

  it('does not resend tiny movements, but does send real movement after 10 s', async () => {
    const { geo, tracker, submit } = setup()
    tracker.start()
    geo.success!(pos(14.55, 121.02))
    await flush()
    clock += 15_000
    geo.success!(pos(14.55001, 121.02)) // ~1 m
    await flush()
    expect(submit).toHaveBeenCalledTimes(1)
    geo.success!(pos(14.551, 121.02)) // ~110 m
    await flush()
    expect(submit).toHaveBeenCalledTimes(2)
  })

  it('goes offline, keeps only the latest fix, and sends it once back online', async () => {
    const { geo, tracker, submit, env, target, last } = setup()
    tracker.start()
    env.online = false
    target.dispatchEvent(new Event('offline'))
    expect(last().status).toBe('offline')

    geo.success!(pos(14.55, 121.02))
    clock += 20_000
    geo.success!(pos(14.56, 121.03))
    await flush()
    expect(submit).not.toHaveBeenCalled()

    env.online = true
    target.dispatchEvent(new Event('online'))
    await flush()
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0]![0]).toMatchObject({ latitude: 14.56 })
  })

  it('treats a network failure as offline and does not drop the fix', async () => {
    let fail = true
    const { geo, tracker, submit, env, target, last } = setup(async () => {
      if (fail) {
        env.online = false
        throw new TypeError('Failed to fetch')
      }
      return { accepted: true, circles: 1 }
    })
    tracker.start()
    geo.success!(pos(14.55, 121.02))
    await flush()
    expect(last().status).toBe('offline')
    fail = false
    env.online = true
    target.dispatchEvent(new Event('online'))
    await flush()
    expect(submit).toHaveBeenCalledTimes(2)
    expect(last().status).toBe('active')
  })

  it('waits and retries when the server says too soon', async () => {
    vi.useFakeTimers()
    let first = true
    const { geo, tracker, submit } = setup(async () => {
      if (first) {
        first = false
        return { accepted: false, reason: 'too_soon', retryAfterMs: 3000 }
      }
      return { accepted: true, circles: 1 }
    })
    tracker.start()
    geo.success!(pos(14.55, 121.02))
    await vi.advanceTimersByTimeAsync(0)
    expect(submit).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2999)
    expect(submit).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(submit).toHaveBeenCalledTimes(2)
    tracker.stop()
  })

  it('says background updates are limited when hidden, and asks for a fresh fix on return', () => {
    const { tracker, env, doc, geo, last } = setup()
    tracker.start()
    env.visible = false
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(last().status).toBe('background')
    env.visible = true
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(geo.oneShot).toHaveLength(1)
  })

  it('stops watching when permission is denied', () => {
    const { tracker, geo, last } = setup()
    tracker.start()
    geo.error!({ code: 1, message: 'denied' } as GeolocationPositionError)
    expect(last().status).toBe('denied')
    expect(geo.cleared).toBe(true)
  })

  it('can be started again after a refusal', () => {
    const { tracker, geo, last } = setup()
    tracker.start()
    geo.error!({ code: 1, message: 'denied' } as GeolocationPositionError)
    geo.success = null
    tracker.start()
    expect(last().status).toBe('acquiring')
    expect(geo.success).not.toBeNull()
  })

  it('reports an unavailable location but keeps watching', () => {
    const { tracker, geo, last } = setup()
    tracker.start()
    geo.error!({ code: 2, message: 'unavailable' } as GeolocationPositionError)
    expect(last().status).toBe('unavailable')
    expect(geo.cleared).toBe(false)
  })

  it('asks for a fresh fix on the heartbeat while still, never resending an old one', async () => {
    vi.useFakeTimers()
    const { tracker, geo, submit } = setup()
    tracker.start()
    geo.success!(pos(14.55, 121.02))
    await vi.advanceTimersByTimeAsync(0)
    expect(submit).toHaveBeenCalledTimes(1)
    clock += 60_000
    await vi.advanceTimersByTimeAsync(60_000)
    expect(geo.oneShot).toHaveLength(1) // requested a new fix
    expect(submit).toHaveBeenCalledTimes(1) // but sent nothing by itself
    tracker.stop()
  })

  it('stop() clears the watch and forgets the last fix', async () => {
    const { tracker, geo, last } = setup()
    tracker.start()
    geo.success!(pos(14.55, 121.02))
    await flush()
    tracker.stop()
    expect(geo.cleared).toBe(true)
    expect(last()).toMatchObject({ status: 'idle', lastFix: null, lastSentAt: null })
  })

  it('ignores positions delivered after stop()', async () => {
    const { tracker, geo, submit } = setup()
    tracker.start()
    const cb = geo.success!
    tracker.stop()
    cb(pos(1, 1))
    await flush()
    expect(submit).not.toHaveBeenCalled()
  })
})

describe('mergeLocation', () => {
  const loc = (userId: string, recordedAt: string, latitude = 1): MemberLocation => ({
    userId,
    circleId: 'c',
    latitude,
    longitude: 1,
    accuracyM: 5,
    speedMps: null,
    heading: null,
    recordedAt,
    receivedAt: recordedAt,
  })

  it('adds new members and replaces with newer fixes', () => {
    const a = loc('a', '2026-12-11T10:00:00Z')
    const list = mergeLocation([], a)
    expect(list).toEqual([a])
    const newer = loc('a', '2026-12-11T10:01:00Z', 2)
    expect(mergeLocation(list, newer)).toEqual([newer])
  })

  it('ignores duplicates and out-of-order events', () => {
    const list = [loc('a', '2026-12-11T10:01:00Z', 2)]
    expect(mergeLocation(list, loc('a', '2026-12-11T10:01:00Z', 9))).toBe(list)
    expect(mergeLocation(list, loc('a', '2026-12-11T10:00:00Z', 9))).toBe(list)
  })
})

describe('LocationTracker when timers have stopped (Android, off screen)', () => {
  it('retries from the next fix once the retry is overdue', async () => {
    vi.useFakeTimers()
    let now = Date.now()
    const submit = vi
      .fn()
      .mockResolvedValueOnce({ accepted: false, reason: 'too_soon', retryAfterMs: 5000 })
      .mockResolvedValue({ accepted: true, circles: 1 })
    const tracker = new LocationTracker({
      geolocation: { watchPosition: () => 1, clearWatch: () => {}, getCurrentPosition: () => {} },
      runsHidden: true,
      submit,
      onChange: () => {},
      now: () => now,
      isOnline: () => true,
      isVisible: () => false,
    })
    const fix = () =>
      tracker.onPosition({
        timestamp: now,
        coords: { latitude: 13.6, longitude: 123.2, accuracy: 5, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
      } as GeolocationPosition)
    try {
      tracker.start()
      fix()
      await Promise.resolve()
      await Promise.resolve()
      expect(submit).toHaveBeenCalledTimes(1)
      // Wall-clock time passes, but no timer ever fires.
      now += 20_000
      fix()
      expect(submit).toHaveBeenCalledTimes(2)
    } finally {
      tracker.stop()
      vi.useRealTimers()
    }
  })
})
