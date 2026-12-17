/**
 * Location for the Android app while it isn't on screen: a native foreground
 * service (with Android's permanent notification) standing in for
 * navigator.geolocation. LocationTracker doesn't know the difference.
 */
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { BackgroundGeolocation } from '@capgo/background-geolocation'
import type { Session } from '@supabase/supabase-js'
import type { TrackerGeolocation } from './location'
import { readStoredSession, supabaseConnection, writeStoredSession } from './supabase'

/** How often Android is asked for a fix, moving or not. The tracker decides which ones are worth sending. */
const FIX_INTERVAL_MS = 20_000

export const backgroundLocationAvailable = () => Capacitor.getPlatform() === 'android'

/** Opens ARACHNEX's page in the phone's settings. */
export const openAppSettings = () => void BackgroundGeolocation.openSettings().catch(() => {})

// start() and stop() are asynchronous on the native side; keep them in order.
let queue: Promise<unknown> = Promise.resolve()
const enqueue = (job: () => Promise<unknown>) => {
  queue = queue.then(job).catch(() => {})
}

const positionError = (code: 1 | 2) =>
  ({ code, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) as GeolocationPositionError

export function createBackgroundGeolocation(
  foreground: Pick<Geolocation, 'getCurrentPosition'>,
): TrackerGeolocation {
  let current = 0
  let cancel: (() => void) | null = null

  return {
    getCurrentPosition: (...args) => foreground.getCurrentPosition(...args),

    watchPosition(onFix, onError) {
      cancel?.()
      const id = ++current
      let live = true
      let started = false

      const begin = () => {
        // Android refuses to start a location service from the background.
        if (!live || started || document.visibilityState !== 'visible') return
        started = true
        document.removeEventListener('visibilitychange', begin)
        enqueue(async () => {
          if (!live) return
          try {
            await BackgroundGeolocation.start(
              {
                backgroundTitle: 'ARACHNEX is sharing your location',
                backgroundMessage: 'Your circles can see where you are. Tap to open and change this.',
                requestPermissions: true,
                stale: false,
                distanceFilter: 0,
                minIntervalMs: FIX_INTERVAL_MS,
                // Indoors GPS can go quiet for a long time.
                networkFallback: true,
              },
              (location, error) => {
                if (!live) return
                if (error) return onError?.(positionError(error.code === 'NOT_AUTHORIZED' ? 1 : 2))
                if (!location) return
                onFix({
                  timestamp: location.time ?? Date.now(),
                  coords: {
                    latitude: location.latitude,
                    longitude: location.longitude,
                    accuracy: location.accuracy,
                    altitude: location.altitude,
                    altitudeAccuracy: location.altitudeAccuracy,
                    heading: location.bearing,
                    speed: location.speed,
                  },
                } as GeolocationPosition)
              },
            )
          } catch (err) {
            if (live) onError?.(positionError((err as { code?: string }).code === 'NOT_AUTHORIZED' ? 1 : 2))
          }
        })
      }

      cancel = () => {
        live = false
        document.removeEventListener('visibilitychange', begin)
        if (started) enqueue(() => BackgroundGeolocation.stop())
      }
      document.addEventListener('visibilitychange', begin)
      begin()
      return id
    },

    clearWatch(id) {
      if (id !== current) return
      cancel?.()
      cancel = null
    },
  }
}

/** A little under the five minutes after which WebView starts suspending a hidden page. */
const WEDGED_AFTER_MS = 4.5 * 60_000

/**
 * A page that was hidden long enough to be suspended doesn't fully recover
 * when it comes back: React stops rendering new data, so a tap on Pause would
 * reach the server and change nothing on the phone. Start it fresh instead.
 * Returns a function that stops watching.
 */
export function reloadAfterLongBackground(reload = () => window.location.reload()): () => void {
  let hiddenAt: number | null = null
  const onChange = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt ??= Date.now()
      return
    }
    const wedged = hiddenAt !== null && Date.now() - hiddenAt >= WEDGED_AFTER_MS
    hiddenAt = null
    if (!wedged) return
    // The new page starts its own service.
    enqueue(() => BackgroundGeolocation.stop())
    // ...but never wait long for the old one to say it has stopped.
    void Promise.race([queue, new Promise((r) => setTimeout(r, 1500))]).then(reload)
  }
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/** Whether a location has to be sent with postWhileHidden() rather than supabase-js. */
export const mustSendNatively = () => Capacitor.isNativePlatform() && document.visibilityState === 'hidden'

async function post(path: string, body: unknown, token?: string) {
  const { url, anonKey } = supabaseConnection()
  let res
  try {
    res = await CapacitorHttp.post({
      url: url + path,
      headers: { apikey: anonKey, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      data: body,
      connectTimeout: 15_000,
      readTimeout: 15_000,
    })
  } catch (err) {
    // Worded like fetch's own error: the tracker treats that as being offline.
    throw { message: `Failed to fetch: ${err instanceof Error ? err.message : String(err)}` }
  }
  if (res.status < 200 || res.status >= 300) {
    const e = res.data as { code?: string; message?: string; msg?: string } | null
    throw { code: e?.code, message: e?.message ?? e?.msg ?? `Request failed (${res.status})` }
  }
  return res.data as unknown
}

async function accessToken(): Promise<string> {
  const session = readStoredSession()
  if (!session) throw { message: 'Not signed in' }
  if ((session.expires_at ?? 0) * 1000 - Date.now() > 30_000) return session.access_token
  const next = (await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token })) as Session
  // Signed out, or renewed by supabase-js, while we were waiting: theirs wins.
  const now = readStoredSession()
  if (!now) throw { message: 'Not signed in' }
  if (now.refresh_token !== session.refresh_token) return now.access_token
  writeStoredSession({ ...next, expires_at: next.expires_at ?? Math.floor(Date.now() / 1000) + next.expires_in })
  return next.access_token
}

/**
 * Calls a database function while the app is off screen. supabase-js can't:
 * after five minutes hidden, WebView suspends things it waits on (timers,
 * Web Locks, message ports, Response bodies) and its requests never finish.
 * This needs only promises and Capacitor's native HTTP.
 */
export async function postWhileHidden(fn: string, args: Record<string, unknown>): Promise<unknown> {
  return post(`/rest/v1/rpc/${fn}`, args, await accessToken())
}
