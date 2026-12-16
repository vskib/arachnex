import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/authStore'
import { useAuthListener } from './useAuth'
import { queryClient } from '@/services/queryClient'
import { closeOfflineCache } from '@/services/offlineCache'

const auth = vi.hoisted(() => ({
  stored: null as unknown,
  getSession: vi.fn(),
  emit: (_event: string, _session: unknown) => {},
}))

vi.mock('@/services/supabase', () => ({
  isSupabaseConfigured: true,
  readStoredSession: () => auth.stored,
  getSupabase: () => ({
    auth: {
      getSession: auth.getSession,
      onAuthStateChange: (cb: typeof auth.emit) => {
        auth.emit = cb
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
  }),
}))

const saved = { refresh_token: 'r', user: { id: 'u1' } }
const status = () => useAuthStore.getState().status
const flush = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('useAuthListener', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    auth.stored = null
    closeOfflineCache()
    queryClient.clear()
    localStorage.clear()
    useAuthStore.setState({ status: 'loading', session: null })
  })
  afterEach(() => vi.useRealTimers())

  it('keeps someone signed in when their token can’t be renewed for lack of signal', async () => {
    auth.stored = saved
    auth.getSession.mockResolvedValue({ data: { session: null }, error: new Error('Failed to fetch') })
    renderHook(() => useAuthListener())
    await flush()
    expect(status()).toBe('signed_in')
    act(() => auth.emit('INITIAL_SESSION', null))
    expect(status()).toBe('signed_in')
  })

  it('opens the app after a short wait while the renewal is still retrying', async () => {
    auth.stored = saved
    auth.getSession.mockReturnValue(new Promise(() => {}))
    renderHook(() => useAuthListener())
    await flush(1000)
    expect(status()).toBe('loading')
    await flush(2000)
    expect(status()).toBe('signed_in')
  })

  it('signs out when the server rejects the session', async () => {
    auth.stored = saved
    auth.getSession.mockReturnValue(new Promise(() => {}))
    renderHook(() => useAuthListener())
    await flush(3000)
    auth.stored = null
    act(() => auth.emit('SIGNED_OUT', null))
    expect(status()).toBe('signed_out')
  })

  const copy = () => {
    const query = {
      queryKey: ['circles', 'u1'],
      queryHash: '["circles","u1"]',
      state: { data: [{ id: 'c1' }], status: 'success', dataUpdatedAt: Date.now() },
    }
    localStorage.setItem('arx-offline-v1-u1', JSON.stringify({ mutations: [], queries: [query] }))
  }

  it('has the saved circles ready by the time the app opens with no signal', async () => {
    auth.stored = saved
    copy()
    auth.getSession.mockResolvedValue({ data: { session: null }, error: new Error('Failed to fetch') })
    renderHook(() => useAuthListener())
    await flush()
    expect(status()).toBe('signed_in')
    expect(queryClient.getQueryData(['circles', 'u1'])).toEqual([{ id: 'c1' }])
    act(() => auth.emit('INITIAL_SESSION', null))
    expect(queryClient.getQueryData(['circles', 'u1'])).toEqual([{ id: 'c1' }])
  })

  it('wipes the saved copy when the server signs this device out', async () => {
    auth.stored = saved
    copy()
    auth.getSession.mockReturnValue(new Promise(() => {}))
    renderHook(() => useAuthListener())
    await flush(3000)
    auth.stored = null
    act(() => auth.emit('SIGNED_OUT', null))
    expect(localStorage.getItem('arx-offline-v1-u1')).toBeNull()
  })

  it('wipes a copy left behind by a session that is already gone', async () => {
    copy()
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    renderHook(() => useAuthListener())
    await flush()
    expect(localStorage.getItem('arx-offline-v1-u1')).toBeNull()
  })

  it('treats a device with nothing saved as signed out', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    renderHook(() => useAuthListener())
    await flush()
    expect(status()).toBe('signed_out')
  })
})
