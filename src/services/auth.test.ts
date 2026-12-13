import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/authStore'
import { fetchOwnProfile } from './auth'

const api = vi.hoisted(() => ({ maybeSingle: vi.fn(), getUser: vi.fn(), signOut: vi.fn() }))

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: api.maybeSingle }) }) }),
    auth: { getUser: api.getUser, signOut: api.signOut },
  }),
}))
vi.mock('./location', () => ({ stopTracking: vi.fn() }))

describe('fetchOwnProfile', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.signOut.mockResolvedValue({ error: null })
    useAuthStore.setState({ status: 'signed_in' })
  })

  it('returns the profile without asking the auth server', async () => {
    api.maybeSingle.mockResolvedValue({ data: { id: 'u1' }, error: null })
    await expect(fetchOwnProfile('u1')).resolves.toEqual({ id: 'u1' })
    expect(api.getUser).not.toHaveBeenCalled()
  })

  it('signs out when the account has been deleted', async () => {
    api.maybeSingle.mockResolvedValue({ data: null, error: null })
    api.getUser.mockResolvedValue({ data: { user: null }, error: { code: 'user_not_found' } })
    await expect(fetchOwnProfile('u1')).rejects.toThrow(/no longer exists/)
    expect(useAuthStore.getState().status).toBe('signed_out')
  })

  it('stays signed in and explains when only the profile is missing', async () => {
    api.maybeSingle.mockResolvedValue({ data: null, error: null })
    api.getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
    await expect(fetchOwnProfile('u1')).rejects.toThrow(/missing its profile/)
    expect(useAuthStore.getState().status).toBe('signed_in')
  })
})
