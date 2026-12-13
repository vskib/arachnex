import { describe, expect, it } from 'vitest'
import { buildPresence, sortPresence } from './presence'
import type { CircleMember } from '@/types/circle'
import type { MemberLocation } from '@/types/location'

const now = new Date('2026-12-11T12:00:00Z')
const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString()

const member = (userId: string, displayName: string, sharing: CircleMember['sharing']): CircleMember => ({
  userId,
  displayName,
  sharing,
  role: 'member',
  username: userId,
  avatarUrl: null,
  avatarFrame: null,
  joinedAt: minsAgo(9999),
  sharingChangedAt: null,
  announcesPlaces: false,
})
const loc = (userId: string, receivedMinsAgo: number): MemberLocation => ({
  userId,
  circleId: 'c',
  latitude: 14.5,
  longitude: 121,
  accuracyM: 10,
  speedMps: null,
  heading: null,
  recordedAt: minsAgo(receivedMinsAgo),
  receivedAt: minsAgo(receivedMinsAgo),
})

describe('buildPresence', () => {
  const members = [
    member('me', 'Maria', 'paused'),
    member('ben', 'Ben', 'on'),
    member('ros', 'Rosario', 'on'),
    member('mig', 'Miguel', 'off'),
  ]
  const locations = [loc('me', 1), loc('ben', 2), loc('ros', 30)]
  const p = buildPresence(members, locations, 'me', now)
  const byId = Object.fromEntries(p.map((x) => [x.member.userId, x]))

  it('marks updates within 5 minutes as live and older ones as last seen', () => {
    expect(byId.ben?.freshness).toBe('live')
    expect(byId.ros?.freshness).toBe('stale')
  })

  it('never invents a location for someone without one', () => {
    expect(byId.mig).toMatchObject({ location: null, freshness: 'none' })
  })

  it('does not present my own stored row as shared while I am paused', () => {
    expect(byId.me).toMatchObject({ isMe: true, location: null, freshness: 'none' })
  })

  it('judges staleness on server receipt time, not the device clock', () => {
    const skewed = { ...loc('ben', 30), recordedAt: now.toISOString() } // device claims "now"
    const [x] = buildPresence([member('ben', 'Ben', 'on')], [skewed], 'me', now)
    expect(x?.freshness).toBe('stale')
  })

  it('sorts me, then live, then last seen, then not sharing', () => {
    expect(sortPresence(p).map((x) => x.member.userId)).toEqual(['me', 'ben', 'ros', 'mig'])
  })
})
