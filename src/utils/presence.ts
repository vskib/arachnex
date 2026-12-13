import type { CircleMember } from '@/types/circle'
import type { Fix, Freshness, MemberLocation } from '@/types/location'
import { formatRelativeTime, isStale, STALE_AFTER_MS } from './formatting'

export interface MemberPresence {
  member: CircleMember
  location: MemberLocation | null
  /** live: updated within 5 min · stale: older (shown as "last seen") · none: no location */
  freshness: Freshness
  isMe: boolean
  /** This member has an open SOS alert in this circle. */
  sos?: boolean
}

/**
 * Combine the roster with the locations the server returned. Staleness is
 * judged on the server receipt time, so a wrong device clock can't make
 * someone look live. Nothing here creates a location that wasn't received.
 */
export function buildPresence(
  members: CircleMember[],
  locations: MemberLocation[],
  myUserId: string,
  now: Date = new Date(),
): MemberPresence[] {
  const byUser = new Map(locations.map((l) => [l.userId, l]))
  return members.map((member) => {
    const isMe = member.userId === myUserId
    // My own stored row stays readable to me while paused; don't present
    // it on the map as if it were being shared.
    const location = isMe && member.sharing !== 'on' ? null : (byUser.get(member.userId) ?? null)
    const freshness: Freshness = !location ? 'none' : isStale(location.receivedAt, now, STALE_AFTER_MS) ? 'stale' : 'live'
    return { member, location, freshness, isMe }
  })
}

/** This device's own position for the "you are here" marker, if tracking. */
export function deviceLocation(fix: Fix | null, myUserId: string, circleId: string): MemberLocation | null {
  if (!fix) return null
  const iso = fix.recordedAt.toISOString()
  return {
    userId: myUserId,
    circleId,
    latitude: fix.latitude,
    longitude: fix.longitude,
    accuracyM: fix.accuracy,
    speedMps: fix.speed,
    heading: fix.heading,
    recordedAt: iso,
    receivedAt: iso,
  }
}

/** Sort: me first, then live, then last seen, then not sharing; by name. */
export function sortPresence(list: MemberPresence[]): MemberPresence[] {
  const rank = (p: MemberPresence) => (p.isMe ? 0 : p.freshness === 'live' ? 1 : p.freshness === 'stale' ? 2 : 3)
  return list.slice().sort((a, b) => rank(a) - rank(b) || a.member.displayName.localeCompare(b.member.displayName))
}

/** One-line status used in lists and details. */
export function presenceLine(p: MemberPresence, now: Date): string {
  if (p.location) {
    const when = formatRelativeTime(p.location.receivedAt, now)
    return p.freshness === 'live' ? `Live · updated ${when}` : `Last seen ${when}`
  }
  if (p.member.sharing === 'paused') return 'Paused sharing'
  if (p.member.sharing === 'on') return p.isMe ? 'Waiting for your first update' : 'No recent location'
  return 'Not sharing'
}
