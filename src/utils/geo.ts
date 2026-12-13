import type { Fix } from '@/types/location'

const EARTH_RADIUS_M = 6_371_008.8

/** Great-circle distance in metres. */
export function haversineMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.latitude - a.latitude)
  const dLng = toRad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Polygon ring approximating a circle of `radiusM` metres, as [lng, lat][]. */
export function circleRing(longitude: number, latitude: number, radiusM: number, steps = 48): [number, number][] {
  const ring: [number, number][] = []
  const latRad = (latitude * Math.PI) / 180
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI)
  const dLng = dLat / Math.max(Math.cos(latRad), 1e-6)
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI
    ring.push([longitude + dLng * Math.cos(t), latitude + dLat * Math.sin(t)])
  }
  return ring
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/**
 * Turn a raw GeolocationPosition into a Fix, or null if it's unusable.
 * Optional fields (speed, heading) become null when missing or invalid;
 * browsers report heading as NaN when the device is stationary.
 */
export function sanitizePosition(pos: {
  coords: { latitude: number; longitude: number; accuracy: number; speed: number | null; heading: number | null }
  timestamp: number
}): Fix | null {
  const { latitude, longitude, accuracy, speed, heading } = pos.coords
  if (!finite(latitude) || !finite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null
  }
  if (!finite(accuracy) || accuracy < 0) return null
  if (!finite(pos.timestamp)) return null
  return {
    latitude,
    longitude,
    accuracy: Math.min(accuracy, 100_000),
    speed: finite(speed) && speed >= 0 && speed <= 343 ? speed : null,
    heading: finite(heading) && heading >= 0 && heading < 360 ? heading : null,
    recordedAt: new Date(pos.timestamp),
  }
}

export interface SubmitPolicy {
  /** Never send more often than this. */
  minIntervalMs: number
  /** Send at least this often while sharing, even when stationary. */
  heartbeatMs: number
  /** Minimum movement to count as "moved". */
  minDistanceM: number
}

export const DEFAULT_SUBMIT_POLICY: SubmitPolicy = {
  minIntervalMs: 10_000,
  heartbeatMs: 60_000,
  minDistanceM: 15,
}

/**
 * Adaptive update policy: send on meaningful movement, otherwise once per
 * heartbeat. "Meaningful" grows with GPS uncertainty so jitter from a poor
 * fix doesn't trigger writes.
 */
export function shouldSubmit(
  last: { latitude: number; longitude: number; sentAt: number } | null,
  next: Fix,
  now: number,
  policy: SubmitPolicy = DEFAULT_SUBMIT_POLICY,
): boolean {
  if (!last) return true
  const elapsed = now - last.sentAt
  if (elapsed < policy.minIntervalMs) return false
  if (elapsed >= policy.heartbeatMs) return true
  const threshold = Math.min(Math.max(policy.minDistanceM, next.accuracy * 0.5), 250)
  return haversineMeters(last, next) >= threshold
}
