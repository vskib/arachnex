import { describe, expect, it } from 'vitest'
import { circleRing, haversineMeters, sanitizePosition, shouldSubmit } from './geo'
import type { Fix } from '@/types/location'

const fix = (lat: number, lng: number, accuracy = 10): Fix => ({
  latitude: lat,
  longitude: lng,
  accuracy,
  speed: null,
  heading: null,
  recordedAt: new Date(0),
})

describe('haversineMeters', () => {
  it('measures known distances', () => {
    // ~111.2 km per degree of latitude
    expect(haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(111_195, -2)
    expect(haversineMeters({ latitude: 14.5547, longitude: 121.0244 }, { latitude: 14.5547, longitude: 121.0244 })).toBe(0)
  })
})

describe('circleRing', () => {
  it('produces a closed ring whose points sit at the radius', () => {
    const ring = circleRing(121.0244, 14.5547, 50, 32)
    expect(ring).toHaveLength(33)
    expect(ring[0]).toEqual(ring[32])
    for (const [lng, lat] of ring) {
      expect(haversineMeters({ latitude: 14.5547, longitude: 121.0244 }, { latitude: lat, longitude: lng })).toBeCloseTo(50, 0)
    }
  })
})

describe('sanitizePosition', () => {
  const raw = (coords: Partial<GeolocationCoordinates>, timestamp = 1_700_000_000_000) => ({
    coords: { latitude: 14.5, longitude: 121, accuracy: 12, speed: null, heading: null, ...coords },
    timestamp,
  })

  it('keeps valid fixes and their GPS time', () => {
    const f = sanitizePosition(raw({ speed: 1.5, heading: 270 }))
    expect(f).toMatchObject({ latitude: 14.5, longitude: 121, accuracy: 12, speed: 1.5, heading: 270 })
    expect(f?.recordedAt.getTime()).toBe(1_700_000_000_000)
  })

  it('drops NaN heading (stationary device) and invalid speed instead of the fix', () => {
    expect(sanitizePosition(raw({ heading: Number.NaN, speed: -1 }))).toMatchObject({ heading: null, speed: null })
  })

  it('rejects unusable coordinates', () => {
    expect(sanitizePosition(raw({ latitude: Number.NaN }))).toBeNull()
    expect(sanitizePosition(raw({ longitude: 200 }))).toBeNull()
    expect(sanitizePosition(raw({ accuracy: -5 }))).toBeNull()
    expect(sanitizePosition(raw({}, Number.NaN))).toBeNull()
  })
})

describe('shouldSubmit (adaptive policy)', () => {
  const sent = { latitude: 14.5, longitude: 121, sentAt: 0 }

  it('always sends the first fix', () => {
    expect(shouldSubmit(null, fix(14.5, 121), 0)).toBe(true)
  })

  it('never sends more often than every 10 s, even when moving', () => {
    expect(shouldSubmit(sent, fix(14.6, 121), 9_999)).toBe(false)
  })

  it('sends after meaningful movement', () => {
    expect(shouldSubmit(sent, fix(14.5003, 121), 15_000)).toBe(true) // ~33 m
  })

  it('ignores GPS jitter smaller than the fix uncertainty', () => {
    // ~33 m move but ±100 m accuracy -> threshold 50 m
    expect(shouldSubmit(sent, fix(14.5003, 121, 100), 15_000)).toBe(false)
  })

  it('sends a heartbeat every 60 s while still', () => {
    expect(shouldSubmit(sent, fix(14.5, 121), 59_000)).toBe(false)
    expect(shouldSubmit(sent, fix(14.5, 121), 60_000)).toBe(true)
  })
})
