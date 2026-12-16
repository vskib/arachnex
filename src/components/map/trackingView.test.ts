import { describe, expect, it } from 'vitest'
import { describeTracking } from './trackingView'
import { createMarkerElement, updateMarkerElement } from './markers'
import { presenceLine, type MemberPresence } from '@/utils/presence'

const now = new Date('2026-12-11T12:00:00Z')

describe('describeTracking', () => {
  it('says "not sharing" whatever the tracker state when no circle is on', () => {
    expect(describeTracking('active', ['off', 'off'], now.getTime(), now, null).label).toBe('Not sharing')
    expect(describeTracking('idle', ['paused'], null, now, null).label).toBe('Sharing paused')
  })

  it('covers every indicator from the spec', () => {
    const on = ['on' as const]
    const label = (s: Parameters<typeof describeTracking>[0]) => describeTracking(s, on, null, now, null).label
    expect(label('active')).toBe('Sharing active')
    expect(label('updating')).toBe('Updating…')
    expect(label('background')).toBe('Background updates limited')
    expect(label('permission-required')).toBe('Permission required')
    expect(label('offline')).toBe('Offline')
    expect(label('unavailable')).toBe('Location unavailable')
  })

  it('shows when the last update was actually sent', () => {
    const v = describeTracking('active', ['on'], now.getTime() - 4 * 60_000, now, null)
    expect(v.detail).toBe('Updated 4 min ago')
  })
})

const presence = (over: Partial<MemberPresence>, sharing: 'on' | 'paused' | 'off' = 'on'): MemberPresence => ({
  isMe: false,
  freshness: 'none',
  location: null,
  member: {
    userId: 'u',
    displayName: 'Ben',
    username: 'ben',
    avatarUrl: null,
    avatarFrame: null,
    role: 'member',
    joinedAt: '',
    sharing,
    sharingChangedAt: null,
    announcesPlaces: false,
  },
  ...over,
})
const location = (minsAgo: number) => ({
  userId: 'u',
  circleId: 'c',
  latitude: 1,
  longitude: 1,
  accuracyM: 5,
  speedMps: null,
  heading: null,
  recordedAt: new Date(now.getTime() - minsAgo * 60_000).toISOString(),
  receivedAt: new Date(now.getTime() - minsAgo * 60_000).toISOString(),
})

describe('presenceLine', () => {
  it('distinguishes live, last seen, paused and not sharing', () => {
    expect(presenceLine(presence({ location: location(2), freshness: 'live' }), now)).toBe('Live · updated 2 min ago')
    expect(presenceLine(presence({ location: location(40), freshness: 'stale' }), now)).toBe('Last seen 40 min ago')
    expect(presenceLine(presence({}, 'paused'), now)).toBe('Paused sharing')
    expect(presenceLine(presence({}, 'off'), now)).toBe('Not sharing')
    expect(presenceLine(presence({}, 'on'), now)).toBe('No recent location')
  })
})

describe('map markers', () => {
  it('render names as text, never as HTML, and expose state for screen readers', () => {
    const el = createMarkerElement(() => {})
    const p = presence({ location: location(40), freshness: 'stale' })
    p.member.displayName = '<img src=x onerror=alert(1)> Ben'
    updateMarkerElement(el, p, false, now)
    expect(el.querySelector('img')).toBeNull()
    expect(el.dataset.state).toBe('stale')
    expect(el.getAttribute('aria-label')).toBe('<img src=x onerror=alert(1)> Ben, last seen 40 min ago')
  })

  it('calls onSelect when tapped', () => {
    let hit = 0
    const el = createMarkerElement(() => hit++)
    el.click()
    expect(hit).toBe(1)
  })
})

describe('describeTracking tone', () => {
  const now = new Date()
  it.each(['active', 'updating'] as const)('%s is not live before a location has been sent', (status) => {
    expect(describeTracking(status, ['on'], null, now, null).tone).toBe('quiet')
  })
  it.each(['active', 'updating'] as const)('%s is live once a location has been sent', (status) => {
    expect(describeTracking(status, ['on'], now.getTime(), now, null).tone).toBe('live')
  })
})
