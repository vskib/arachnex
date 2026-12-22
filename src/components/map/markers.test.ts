import { describe, expect, it } from 'vitest'
import { FRAMES, frameShapes, toFrameId } from '@/components/ui/avatarFrames'
import type { FrameId } from '@/components/ui/avatarFrames'
import type { MemberPresence } from '@/utils/presence'
import sql from '../../../supabase/migrations/20261223000033_twelve_avatar_borders.sql?raw'
import { createMarkerElement, updateMarkerElement } from './markers'

const person = (avatarFrame: string | null, sos = false) =>
  ({
    member: { userId: 'u1', displayName: 'Maria Clara', avatarUrl: null, avatarFrame },
    location: null,
    freshness: 'live',
    isMe: false,
    sos,
  }) as unknown as MemberPresence

describe('borders', () => {
  it('match the ones the database accepts', () => {
    const allowed = [...sql.split('avatar_frame in (')[1]!.split(')')[0]!.matchAll(/'(\w+)'/g)].map((m) => m[1])
    expect(FRAMES.map((f) => f.id)).toEqual(allowed)
  })

  it('includes all twelve borders from the collection', () => {
    const collection = [
      'brand_new_day',
      'anti_venom',
      'mr_negative',
      'jackpot',
      'menace',
      'overdrive',
      'screwball',
      'spider_tracer',
      'daily_bugle',
      'freak',
      'paper_doll',
      'inner_demon',
    ] as const satisfies readonly FrameId[]
    expect(FRAMES.slice(-collection.length).map((frame) => frame.id)).toEqual(collection)
    expect(collection.every((frame) => frameShapes(frame).length > 0)).toBe(true)
  })

  it('fall back to plain when unknown or missing', () => {
    expect([undefined, null, 'nope', 'legs'].map(toFrameId)).toEqual(['plain', 'plain', 'plain', 'legs'])
  })

  it('are drawn around the initials, and removed during an SOS', () => {
    const el = createMarkerElement(() => {})
    const paths = () => el.querySelectorAll('.ax-marker__frame path').length
    updateMarkerElement(el, person('web'), false, new Date())
    expect(paths()).toBe(frameShapes('web').length)
    expect(el.querySelector('.ax-marker__face')).toHaveTextContent('MC')
    updateMarkerElement(el, person('web', true), false, new Date())
    expect(paths()).toBe(0)
    updateMarkerElement(el, person('web'), false, new Date())
    expect(paths()).toBe(frameShapes('web').length)
  })
})
