import { describe, expect, it } from 'vitest'
import type { ActivityEntry, PlaceEventType } from '@/types/activity'
import type { ActivityEventType } from '@/types/database'
import { describeActivity, groupByDay } from './describeActivity'

const entry = (
  type: ActivityEventType | PlaceEventType,
  metadata: Record<string, unknown> = {},
  actorId: string | null = 'ben',
  createdAt = '2026-12-13T10:00:00Z',
): ActivityEntry => ({ id: type + createdAt, circleId: 'c', actorId, type, metadata, createdAt })

describe('describeActivity', () => {
  it('names the actor from the snapshot, and says "You" for my own entries', () => {
    const e = entry('member_left', { actor_name: 'Ben' })
    expect(describeActivity(e, 'ana').text).toBe('Ben left the circle')
    expect(describeActivity(e, 'ben').text).toBe('You left the circle')
  })

  it('does not say "You" when both ids are missing', () => {
    expect(describeActivity(entry('check_in', {}, null), undefined).text).toBe('Someone checked in')
  })

  it('describes role changes, speaking to the person it happened to', () => {
    const up = entry('member_role_changed', { actor_name: 'Ben', user_id: 'mia', display_name: 'Mia', role: 'admin' })
    expect(describeActivity(up, 'ana').text).toBe('Ben made Mia an admin')
    expect(describeActivity(up, 'mia').text).toBe('Ben made you an admin')
    expect(describeActivity(up, 'ben').text).toBe('You made Mia an admin')
    const down = entry('member_role_changed', { actor_name: 'Ben', user_id: 'mia', display_name: 'Mia', role: 'member' })
    expect(describeActivity(down, 'ana').text).toBe('Ben made Mia a member')
  })

  it('shows a check-in note', () => {
    expect(describeActivity(entry('check_in', { actor_name: 'Ben', note: 'Home safe' }), 'ana').note).toBe('Home safe')
  })

  it('tells apart closing your own SOS and an owner closing someone else’s', () => {
    expect(describeActivity(entry('sos_resolved', { actor_name: 'Ben', sender_name: 'Ben' }), 'ana').text).toBe(
      'Ben marked their SOS as resolved',
    )
    expect(describeActivity(entry('sos_resolved', { actor_name: 'Ana', sender_name: 'Ben' }, 'ana'), 'ana').text).toBe(
      'You marked Ben’s SOS as resolved',
    )
    expect(describeActivity(entry('sos_cancelled', { actor_name: 'Ben', sender_name: 'Ben' }), 'ben').text).toBe(
      'You cancelled your SOS',
    )
  })

  it('tells apart arriving and being found safe by someone else', () => {
    const own = entry('thread_released', { actor_name: 'Ben', user_id: 'ben', display_name: 'Ben' })
    expect(describeActivity(own, 'ana').text).toBe('Ben arrived and let go of the thread')
    const found = entry('thread_released', { actor_name: 'Ana', user_id: 'ben', display_name: 'Ben' }, 'ana')
    expect(describeActivity(found, 'cat').text).toBe('Ana checked: Ben is safe')
    expect(describeActivity(found, 'ben').text).toBe('Ana checked: you’re safe')
  })

  it('says when a thread let go by itself, so it isn’t taken for their own word', () => {
    const m = { actor_name: 'Ben', user_id: 'ben', display_name: 'Ben', auto: true }
    expect(describeActivity(entry('thread_released', m), 'ana').text).toBe('Ben’s thread let go by itself on arrival')
    expect(describeActivity(entry('thread_released', { ...m, late: true }), 'ben').text).toBe(
      'Your thread let go by itself on arrival, after it snapped',
    )
  })

  it('names the place someone arrived at', () => {
    const m = { actor_name: 'Ben', place_name: 'Home' }
    expect(describeActivity(entry('place_arrived', m), 'ana').text).toBe('Ben arrived at Home')
    expect(describeActivity(entry('place_left', m), 'ana').text).toBe('Ben left Home')
  })

  it('never names someone who deleted their account', () => {
    expect(describeActivity(entry('member_left', { account_deleted: true }, null), 'ana').text).toBe(
      'A member deleted their account',
    )
  })
})

describe('groupByDay', () => {
  it('groups newest-first entries under day headings', () => {
    const now = new Date(2026, 11, 13, 12)
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
    const days = groupByDay(
      [
        entry('check_in', {}, 'ben', at(13, 11)),
        entry('check_in', {}, 'ben', at(13, 1)),
        entry('check_in', {}, 'ben', at(12, 23)),
        entry('check_in', {}, 'ben', at(1, 9)),
      ],
      now,
    )
    expect(days.map((d) => d.entries.length)).toEqual([2, 1, 1])
    expect(days.slice(0, 2).map((d) => d.label)).toEqual(['Today', 'Yesterday'])
  })
})
