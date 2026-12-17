import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PresenceLine } from './PresenceLine'
import { toMemberLocation } from '@/services/location'
import type { MemberPresence } from '@/utils/presence'

const now = new Date('2026-12-17T10:40:00Z')

function show(battery: { batteryPct?: number | null; charging?: boolean | null }) {
  const p: MemberPresence = {
    member: {
      userId: 'm', displayName: 'Mika', role: 'member', username: 'mika', avatarUrl: null, avatarFrame: null,
      joinedAt: '2026-12-01T00:00:00Z', sharing: 'on', sharingChangedAt: null, announcesPlaces: false,
    },
    location: {
      userId: 'm', circleId: 'c', latitude: 13.6, longitude: 123.2, accuracyM: 10, speedMps: null, heading: null,
      recordedAt: '2026-12-17T10:00:00Z', receivedAt: '2026-12-17T10:00:00Z', ...battery,
    },
    freshness: 'stale',
    isMe: false,
  }
  return render(<PresenceLine presence={p} now={now} />).container
}

describe('PresenceLine', () => {
  it('shows the level after the last-seen time, red when low', () => {
    expect(show({ batteryPct: 4 }).textContent).toMatch(/^Last seen .+ · 4%$/)
    expect(screen.getByText('4%').className).toContain('text-alert')
  })
  it('is red at 19 and not at 20', () => {
    show({ batteryPct: 19 })
    show({ batteryPct: 20 })
    expect(screen.getByText('19%').className).toContain('text-alert')
    expect(screen.getByText('20%').className).not.toContain('text-alert')
  })
  it('shows an empty battery', () => {
    expect(show({ batteryPct: 0 }).textContent).toContain('0%')
  })
  it('shows a bolt while charging, and none otherwise', () => {
    show({ batteryPct: 62, charging: false })
    expect(screen.queryByLabelText('charging')).toBeNull()
    show({ batteryPct: 62, charging: true })
    expect(screen.getByLabelText('charging')).toBeTruthy()
  })
  it('shows nothing about battery when there is no reading', () => {
    expect(show({ batteryPct: null, charging: null }).textContent).not.toContain('%')
    expect(show({}).textContent).not.toContain('%')
  })
  it('shows nothing about battery without a location', () => {
    const p: MemberPresence = {
      member: {
        userId: 'm', displayName: 'Mika', role: 'member', username: 'mika', avatarUrl: null, avatarFrame: null,
        joinedAt: '2026-12-01T00:00:00Z', sharing: 'paused', sharingChangedAt: null, announcesPlaces: false,
      },
      location: null, freshness: 'none', isMe: false,
    }
    expect(render(<PresenceLine presence={p} now={now} />).container.textContent).toBe('Paused sharing')
  })
})

describe('toMemberLocation', () => {
  it('carries battery and charging over from the row', () => {
    const l = toMemberLocation({
      user_id: 'm', circle_id: 'c', latitude: 13.6, longitude: 123.2, accuracy_m: 10, speed_mps: null, heading: null,
      recorded_at: 'x', received_at: 'x', battery_pct: 4, charging: true,
    })
    expect(l).toMatchObject({ batteryPct: 4, charging: true })
  })
})
