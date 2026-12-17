import { getSupabase } from './supabase'
import { isDbError } from './errors'
import { readBattery } from '@/utils/battery'
import type { Fix, MemberLocation, SubmitResult, TrackingStatus } from '@/types/location'
import { DEFAULT_SUBMIT_POLICY, sanitizePosition, shouldSubmit, type SubmitPolicy } from '@/utils/geo'
import { useTrackingStore } from '@/stores/trackingStore'
import { createBackgroundGeolocation, mustSendNatively, postWhileHidden } from './backgroundLocation'

// ---------------------------------------------------------------------------
// Server calls
// ---------------------------------------------------------------------------

export async function submitLocation(fix: Fix): Promise<SubmitResult> {
  const battery = await readBattery()
  const args = {
    p_latitude: fix.latitude,
    p_longitude: fix.longitude,
    p_accuracy_m: fix.accuracy,
    p_recorded_at: fix.recordedAt.toISOString(),
    p_speed_mps: fix.speed,
    p_heading: fix.heading,
    ...(battery && { p_battery: battery.pct, p_charging: battery.charging }),
  }
  let data: unknown
  if (mustSendNatively()) {
    data = await postWhileHidden('submit_location', args)
  } else {
    const res = await getSupabase().rpc('submit_location', args)
    if (res.error) throw res.error
    data = res.data
  }
  const r = data as { accepted: boolean; circles?: number; reason?: string; retry_after_ms?: number }
  if (r.accepted) return { accepted: true, circles: r.circles ?? 0 }
  if (r.reason === 'too_soon') return { accepted: false, reason: 'too_soon', retryAfterMs: r.retry_after_ms ?? 5000 }
  return { accepted: false, reason: r.reason === 'not_sharing' ? 'not_sharing' : 'out_of_order' }
}

type LocationRowView = {
  user_id: string
  circle_id: string
  latitude: number | null
  longitude: number | null
  accuracy_m: number | null
  speed_mps: number | null
  heading: number | null
  recorded_at: string
  received_at: string
  battery_pct?: number | null
  charging?: boolean | null
}

export function toMemberLocation(r: LocationRowView): MemberLocation | null {
  if (r.latitude == null || r.longitude == null) return null
  return {
    userId: r.user_id,
    circleId: r.circle_id,
    latitude: r.latitude,
    longitude: r.longitude,
    accuracyM: r.accuracy_m,
    speedMps: r.speed_mps,
    heading: r.heading,
    recordedAt: r.recorded_at,
    receivedAt: r.received_at,
    batteryPct: r.battery_pct ?? null,
    charging: r.charging ?? null,
  }
}

/** Latest locations in a circle. RLS returns only consented, fresh rows. */
export async function getCircleLocations(circleId: string): Promise<MemberLocation[]> {
  const { data, error } = await getSupabase()
    .from('member_locations')
    .select('user_id, circle_id, latitude, longitude, accuracy_m, speed_mps, heading, battery_pct, charging, recorded_at, received_at')
    .eq('circle_id', circleId)
  if (error) throw error
  return data.map(toMemberLocation).filter((l): l is MemberLocation => l !== null)
}

/**
 * Merge a realtime update into the current list. Ignores duplicates and
 * out-of-order events: a row only replaces one with an older GPS time.
 */
export function mergeLocation(list: MemberLocation[], incoming: MemberLocation): MemberLocation[] {
  const i = list.findIndex((l) => l.userId === incoming.userId)
  if (i === -1) return [...list, incoming]
  const current = list[i]!
  if (new Date(incoming.recordedAt).getTime() <= new Date(current.recordedAt).getTime()) return list
  const next = list.slice()
  next[i] = incoming
  return next
}

// ---------------------------------------------------------------------------
// LocationTracker: watches this device and sends fixes. Never invents a
// position; reports honestly when the browser stops delivering them.
// ---------------------------------------------------------------------------

export interface TrackerState {
  status: TrackingStatus
  lastFix: Fix | null
  /** Wall-clock ms of the last accepted send. */
  lastSentAt: number | null
  message: string | null
}

/** The part of navigator.geolocation the tracker uses. */
export type TrackerGeolocation = Pick<Geolocation, 'watchPosition' | 'clearWatch' | 'getCurrentPosition'>

export interface TrackerDeps {
  geolocation: TrackerGeolocation | undefined
  /** True if fixes keep coming while the app is off screen. */
  runsHidden?: boolean
  submit: (fix: Fix) => Promise<SubmitResult>
  onChange: (state: TrackerState) => void
  now?: () => number
  isOnline?: () => boolean
  isVisible?: () => boolean
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'>
  doc?: Pick<Document, 'addEventListener' | 'removeEventListener'>
  policy?: SubmitPolicy
}

const WATCH_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 }

export class LocationTracker {
  private state: TrackerState = { status: 'idle', lastFix: null, lastSentAt: null, message: null }
  private watchId: number | null = null
  private lastSent: { latitude: number; longitude: number; sentAt: number } | null = null
  private pending: Fix | null = null
  private inFlight = false
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private retryAt = 0
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private running = false
  private readonly now: () => number
  private readonly isOnline: () => boolean
  private readonly isVisible: () => boolean
  private readonly policy: SubmitPolicy
  private readonly deps: TrackerDeps

  constructor(deps: TrackerDeps) {
    this.deps = deps
    this.now = deps.now ?? (() => Date.now())
    this.isOnline = deps.isOnline ?? (() => navigator.onLine)
    this.isVisible = deps.isVisible ?? (() => document.visibilityState === 'visible')
    this.policy = deps.policy ?? DEFAULT_SUBMIT_POLICY
  }

  get snapshot(): TrackerState {
    return this.state
  }

  get isRunning(): boolean {
    return this.running
  }

  start() {
    if (this.running) return
    const geo = this.deps.geolocation
    if (!geo) {
      this.set({ status: 'unsupported', message: 'This browser can’t share location.' })
      return
    }
    this.running = true
    this.set({ status: 'acquiring', message: null })
    this.watchId = geo.watchPosition(this.onPosition, this.onError, WATCH_OPTIONS)
    const target = this.deps.target ?? window
    const doc = this.deps.doc ?? document
    target.addEventListener('online', this.onOnline)
    target.addEventListener('offline', this.onOffline)
    doc.addEventListener('visibilitychange', this.onVisibility)
    if (!this.isLive()) this.set({ status: 'background' })
    // watchPosition may stay silent while the device is still, so ask for a
    // fresh fix once per heartbeat. Old fixes are never re-sent.
    this.heartbeatTimer = setInterval(this.onHeartbeat, this.policy.heartbeatMs)
  }

  private isLive() {
    return this.isVisible() || Boolean(this.deps.runsHidden)
  }

  private readonly onHeartbeat = () => {
    if (!this.running || this.watchId === null || !this.isVisible()) return
    const since = this.lastSent ? this.now() - this.lastSent.sentAt : Infinity
    if (since < this.policy.heartbeatMs) return
    this.deps.geolocation?.getCurrentPosition(this.onPosition, this.onError, { ...WATCH_OPTIONS, maximumAge: 30_000 })
  }

  stop() {
    if (this.watchId !== null) this.deps.geolocation?.clearWatch(this.watchId)
    this.watchId = null
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer)
    this.heartbeatTimer = null
    const target = this.deps.target ?? window
    const doc = this.deps.doc ?? document
    target.removeEventListener('online', this.onOnline)
    target.removeEventListener('offline', this.onOffline)
    doc.removeEventListener('visibilitychange', this.onVisibility)
    this.running = false
    this.pending = null
    this.lastSent = null
    this.set({ status: 'idle', lastFix: null, lastSentAt: null, message: null })
  }

  /** Testing hook and visibility refresh: feed a raw position in. */
  readonly onPosition = (pos: GeolocationPosition) => {
    if (!this.running) return
    const fix = sanitizePosition(pos)
    if (!fix) return
    this.set({ lastFix: fix, message: null })
    if (this.state.status === 'acquiring' || this.state.status === 'unavailable') {
      this.set({ status: this.isLive() ? 'active' : 'background' })
    }
    this.consider(fix)
  }

  /**
   * Send now, later, or not at all. Movement that comes too soon after the
   * last send is kept (newest fix only) and sent once the minimum interval is
   * over: the browser may stay silent afterwards if the person has stopped.
   */
  private consider(fix: Fix) {
    if (shouldSubmit(this.lastSent, fix, this.now(), this.policy)) {
      void this.send(fix)
      return
    }
    if (this.retryTimer) {
      // Off screen, timers can stop running altogether; a fix that arrives
      // after the retry was due does the retrying itself.
      if (this.now() >= this.retryAt) {
        clearTimeout(this.retryTimer)
        this.retryTimer = null
        void this.send(fix)
        return
      }
      this.pending = fix
      return
    }
    if (!this.lastSent) return
    const earliest = this.lastSent.sentAt + this.policy.minIntervalMs
    if (this.now() < earliest && shouldSubmit(this.lastSent, fix, earliest, this.policy)) {
      this.pending = fix
      this.scheduleRetry(earliest - this.now())
    }
  }

  private readonly onError = (err: GeolocationPositionError) => {
    if (!this.running) return
    if (err.code === 1) {
      // PERMISSION_DENIED: nothing more will arrive. Stop fully, so that
      // "Try again" can start over.
      this.stop()
      this.set({ status: 'denied', message: 'Location access is blocked for this site.' })
      return
    }
    // POSITION_UNAVAILABLE or TIMEOUT: keep watching; the browser retries.
    this.set({
      status: 'unavailable',
      message: err.code === 3 ? 'Waiting for a GPS fix is taking a while.' : 'Your device can’t find its location right now.',
    })
  }

  private async send(fix: Fix): Promise<void> {
    if (this.inFlight) {
      this.pending = fix
      return
    }
    if (!this.isOnline()) {
      this.pending = fix
      this.set({ status: 'offline' })
      return
    }
    this.inFlight = true
    this.pending = null
    const visibleStatus = this.isLive() ? 'active' : 'background'
    this.set({ status: 'updating' })
    try {
      const result = await this.deps.submit(fix)
      if (result.accepted) {
        this.lastSent = { latitude: fix.latitude, longitude: fix.longitude, sentAt: this.now() }
        this.set({ status: visibleStatus, lastSentAt: this.now(), message: null })
      } else if (result.reason === 'too_soon') {
        this.pending = this.pending ?? fix
        this.set({ status: visibleStatus })
        this.scheduleRetry(result.retryAfterMs)
      } else {
        // not_sharing (consent changed elsewhere) or out_of_order: drop it.
        this.set({ status: visibleStatus })
      }
    } catch (err) {
      const offline = !this.isOnline() || (isDbError(err) && /fetch|network|load failed/i.test(err.message))
      this.pending = this.pending ?? fix
      if (offline) {
        this.set({ status: 'offline' })
      } else {
        // Server rejected it (e.g. device clock badly wrong). Keep watching.
        this.pending = null
        this.set({
          status: 'unavailable',
          message: isDbError(err) ? err.message : 'Couldn’t send your location.',
        })
      }
    } finally {
      this.inFlight = false
    }
    if (this.pending && this.isOnline() && !this.retryTimer && this.state.status !== 'offline') {
      const next = this.pending
      this.pending = null
      this.consider(next)
    }
  }

  private scheduleRetry(ms: number) {
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryAt = this.now() + Math.max(250, ms)
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      if (this.pending && this.running) {
        const next = this.pending
        this.pending = null
        void this.send(next)
      }
    }, Math.max(250, ms))
  }

  private readonly onOnline = () => {
    if (!this.running) return
    this.set({ status: this.isLive() ? 'active' : 'background' })
    // Send only the latest fix; positions recorded while offline are not replayed.
    if (this.pending) {
      const next = this.pending
      this.pending = null
      void this.send(next)
    }
  }

  private readonly onOffline = () => {
    if (this.running) this.set({ status: 'offline' })
  }

  private readonly onVisibility = () => {
    if (!this.running) return
    if (!this.isVisible()) {
      if (!this.deps.runsHidden) this.set({ status: 'background' })
      return
    }
    this.set({ status: this.isOnline() ? 'active' : 'offline' })
    // Browsers often pause the watch while hidden: ask for a fresh fix now.
    this.deps.geolocation?.getCurrentPosition(this.onPosition, this.onError, { ...WATCH_OPTIONS, maximumAge: 0 })
  }

  private set(patch: Partial<TrackerState>) {
    this.state = { ...this.state, ...patch }
    this.deps.onChange(this.state)
  }
}

/** Current browser permission, where the Permissions API supports it. */
export async function queryLocationPermission(): Promise<PermissionState | 'unknown'> {
  try {
    if (!navigator.permissions?.query) return 'unknown'
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return status.state
  } catch {
    return 'unknown' // e.g. older Safari
  }
}

// ---------------------------------------------------------------------------
// One tracker per tab, created lazily (no navigator access at import time).
// ---------------------------------------------------------------------------
let tracker: LocationTracker | null = null
let background = false

function getTracker(): LocationTracker {
  const browser = typeof navigator !== 'undefined' ? navigator.geolocation : undefined
  tracker ??= new LocationTracker({
    geolocation: background && browser ? createBackgroundGeolocation(browser) : browser,
    runsHidden: background,
    submit: submitLocation,
    onChange: (state) => useTrackingStore.getState().setState(state),
  })
  return tracker
}

/** Start watching this device (after an explicit "share" or "allow" tap, or when already granted). */
export function startTracking() {
  getTracker().start()
}

/** Android app only: keep sending while the app is off screen. Takes effect at once. */
export function setBackgroundTracking(on: boolean) {
  if (on === background) return
  background = on
  const wasRunning = isTracking()
  if (wasRunning) stopTracking()
  tracker = null
  if (wasRunning) startTracking()
}

export function isTracking(): boolean {
  return tracker?.isRunning ?? false
}

/** Stop watching and forget the last fix (sign-out, sharing turned off everywhere). */
export function stopTracking() {
  tracker?.stop()
  useTrackingStore.getState().reset()
}
