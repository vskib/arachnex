import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ getSupabase: () => ({ rpc }) }))

import { saveOwnAppRating } from './appRating'

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ error: null })
})

describe('saveOwnAppRating', () => {
  it('leaves feedback out when none is given, so the saved one is kept', async () => {
    await saveOwnAppRating('u1', 4)
    expect(rpc).toHaveBeenCalledWith('save_app_rating', { p_rating: 4 })
  })

  it('sends an empty string to clear it', async () => {
    await saveOwnAppRating('u1', 4, '   ')
    expect(rpc).toHaveBeenCalledWith('save_app_rating', { p_rating: 4, p_feedback: '' })
  })

  it('sends trimmed feedback', async () => {
    await saveOwnAppRating('u1', 4, ' Nice ')
    expect(rpc).toHaveBeenCalledWith('save_app_rating', { p_rating: 4, p_feedback: 'Nice' })
  })
})
