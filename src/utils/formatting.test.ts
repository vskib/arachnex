import { describe, expect, it } from 'vitest'
import { formatAccuracy, formatCoordinates, formatRelativeTime, initials, isStale } from './formatting'

const now = new Date('2026-12-11T10:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

describe('formatRelativeTime', () => {
  it('formats recent, minute, hour and day ranges', () => {
    expect(formatRelativeTime(ago(10_000), now)).toBe('just now')
    expect(formatRelativeTime(ago(4 * 60_000), now)).toBe('4 min ago')
    expect(formatRelativeTime(ago(2 * 3_600_000), now)).toBe('2 h ago')
    expect(formatRelativeTime(ago(3 * 86_400_000), now)).toBe('3 d ago')
  })
  it('treats future timestamps (clock skew) as just now', () => {
    expect(formatRelativeTime(new Date(now.getTime() + 60_000).toISOString(), now)).toBe('just now')
  })
  it('handles invalid input without throwing', () => {
    expect(formatRelativeTime('not a date', now)).toBe('unknown')
  })
})

describe('isStale', () => {
  it('is fresh within 5 minutes and stale after', () => {
    expect(isStale(ago(4 * 60_000), now)).toBe(false)
    expect(isStale(ago(6 * 60_000), now)).toBe(true)
  })
  it('treats unparseable timestamps as stale, never live', () => {
    expect(isStale('garbage', now)).toBe(true)
  })
})

describe('formatCoordinates', () => {
  it('uses hemisphere letters', () => {
    expect(formatCoordinates(14.5547, 121.0244, 4)).toBe('14.5547° N, 121.0244° E')
    expect(formatCoordinates(-33.8688, -70.6693, 2)).toBe('33.87° S, 70.67° W')
  })
})

describe('formatAccuracy', () => {
  it('formats metres and kilometres', () => {
    expect(formatAccuracy(12.4)).toBe('±12 m')
    expect(formatAccuracy(2500)).toBe('±2.5 km')
    expect(formatAccuracy(null)).toBe('Accuracy unknown')
  })
})

describe('initials', () => {
  it('handles one, two and many names', () => {
    expect(initials('Alice')).toBe('AL')
    expect(initials('Maria Clara')).toBe('MC')
    expect(initials('  Juan  de la Cruz ')).toBe('JC')
    expect(initials('')).toBe('?')
  })
})
