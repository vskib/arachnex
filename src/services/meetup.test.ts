import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ results: {} as Record<string, { data: unknown; error: unknown }> }))
vi.mock('./supabase', () => ({
  getSupabase: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {}
      for (const name of ['select', 'eq', 'maybeSingle']) chain[name] = () => chain
      chain.then = (resolve: (v: unknown) => void) => resolve(db.results[table])
      return chain
    },
  }),
}))

import { getMeetup } from './meetup'

beforeEach(() => {
  db.results = {}
})

describe('getMeetup', () => {
  it.each(['PGRST205', '42P01'])('says the feature is off while the database has no meet-ups (%s)', async (code) => {
    db.results.meetups = { data: null, error: { code, message: 'no such table' } }
    await expect(getMeetup('c')).resolves.toEqual({ available: false, meetup: null })
  })

  it('still reports other failures', async () => {
    db.results.meetups = { data: null, error: { code: '500', message: 'down' } }
    await expect(getMeetup('c')).rejects.toMatchObject({ message: 'down' })
  })

  it('is empty when the circle has none', async () => {
    db.results.meetups = { data: null, error: null }
    await expect(getMeetup('c')).resolves.toEqual({ available: true, meetup: null })
  })

  it('returns the meet-up with everyone’s answers', async () => {
    db.results.meetups = {
      data: { id: 'm', circle_id: 'c', created_by: 'ana', name: 'SM', latitude: 14.5, longitude: 121, meet_at: 't', created_at: 't0' },
      error: null,
    }
    db.results.meetup_responses = { data: [{ user_id: 'ana', status: 'arrived', arrived_at: 't1' }], error: null }
    await expect(getMeetup('c')).resolves.toEqual({
      available: true,
      meetup: {
        id: 'm', createdBy: 'ana', name: 'SM', latitude: 14.5, longitude: 121, meetAt: 't',
        answers: { ana: { status: 'arrived', arrivedAt: 't1' } },
      },
    })
  })
})
