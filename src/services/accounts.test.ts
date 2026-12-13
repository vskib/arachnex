import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { forgetAccount, listAccounts, rememberAccount, switchAccount } from './accounts'

const api = vi.hoisted(() => ({ refresh: vi.fn(), setSession: vi.fn() }))

vi.mock('./supabase', () => ({
  getSupabase: () => ({ auth: { setSession: api.setSession } }),
  createDetachedClient: () => ({ auth: { refreshSession: api.refresh } }),
}))

const session = (id: string, token: string) =>
  ({ access_token: `a-${token}`, refresh_token: token, user: { id, email: `${id}@example.test` } }) as Session

describe('saved accounts', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetAllMocks()
    api.setSession.mockResolvedValue({ error: null })
    rememberAccount(session('ana', 'r1'))
    rememberAccount(session('ben', 'r2'))
  })

  it('keeps one entry per account, with its newest token', () => {
    rememberAccount(session('ana', 'r3'))
    expect(listAccounts().map((a) => [a.userId, a.refreshToken])).toEqual([
      ['ana', 'r3'],
      ['ben', 'r2'],
    ])
    forgetAccount('ana')
    expect(listAccounts().map((a) => a.userId)).toEqual(['ben'])
  })

  it('survives corrupt storage', () => {
    localStorage.setItem('arx-accounts', '{not json')
    expect(listAccounts()).toEqual([])
    localStorage.setItem('arx-accounts', '[null, {"userId": 1}]')
    expect(listAccounts()).toEqual([])
  })

  it('switches with a renewed token and saves it', async () => {
    const renewed = session('ben', 'r9')
    api.refresh.mockResolvedValue({ data: { session: renewed }, error: null })
    await switchAccount('ben')
    expect(api.refresh).toHaveBeenCalledWith({ refresh_token: 'r2' })
    expect(api.setSession).toHaveBeenCalledWith(renewed)
    expect(listAccounts()[1]?.refreshToken).toBe('r9')
  })

  it('forgets an account the server has signed out, leaving the current one alone', async () => {
    api.refresh.mockResolvedValue({ data: { session: null }, error: { status: 400, message: 'Invalid Refresh Token' } })
    await expect(switchAccount('ben')).rejects.toThrow(/Sign in again/)
    expect(listAccounts().map((a) => a.userId)).toEqual(['ana'])
    expect(api.setSession).not.toHaveBeenCalled()
  })

  it('keeps the account when the server can’t be reached', async () => {
    api.refresh.mockResolvedValue({ data: { session: null }, error: { status: 0, message: 'Failed to fetch' } })
    await expect(switchAccount('ben')).rejects.toMatchObject({ message: 'Failed to fetch' })
    expect(listAccounts()).toHaveLength(2)
  })
})
