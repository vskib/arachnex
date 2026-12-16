import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured, readStoredSession } from '@/services/supabase'
import { forgetAccount, rememberAccount } from '@/services/accounts'
import { fetchOwnProfile } from '@/services/auth'
import { disconnectPush } from '@/services/push'
import { closeOfflineCache, openOfflineCache, wipeAllOfflineCaches } from '@/services/offlineCache'
import { queryClient } from '@/services/queryClient'
import { useAuthStore } from '@/stores/authStore'

/** How long to wait for an expired token to renew before opening the app anyway. */
const RESTORE_WAIT_MS = 2500

/**
 * Subscribes once (from App) to Supabase auth changes and mirrors the
 * session into the auth store. Also clears cached private data whenever
 * the signed-in user changes, e.g. a sign-out in another tab.
 */
export function useAuthListener() {
  const setSession = useAuthStore((s) => s.setSession)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSession(null)
      return
    }
    const supabase = getSupabase()
    let lastUserId: string | null = null

    // With no signal, supabase-js retries for about 25 seconds before giving
    // up. Don't hold people on the loading screen for that.
    const openAnyway = setTimeout(() => {
      const stored = readStoredSession()
      if (!stored || useAuthStore.getState().status !== 'loading') return
      lastUserId = stored.user.id
      openOfflineCache(queryClient, stored.user.id) // before the app renders
      setSession(stored)
    }, RESTORE_WAIT_MS)

    supabase.auth
      .getSession()
      .then(({ data }) => {
        // No signal isn't a sign-out: keep the saved session until the server
        // can renew it, or rejects it.
        const session = data.session ?? readStoredSession()
        lastUserId = session?.user.id ?? null
        if (session) openOfflineCache(queryClient, session.user.id)
        else wipeAllOfflineCaches()
        setSession(session)
      })
      .catch((err: unknown) => {
        console.error('[auth] failed to restore session', err)
        setSession(null)
      })

    const { data } = supabase.auth.onAuthStateChange((event, reported) => {
      const session = reported ?? (event === 'SIGNED_OUT' ? null : readStoredSession())
      const userId = session?.user.id ?? null
      if (reported) rememberAccount(reported)
      else if (event === 'SIGNED_OUT' && lastUserId) {
        forgetAccount(lastUserId)
        // Signed out by the server, so signOut() didn't run. Not awaited:
        // supabase-js holds its lock until this listener returns.
        void disconnectPush()
      }
      const changed = userId !== lastUserId
      if (changed) {
        closeOfflineCache()
        queryClient.clear()
        lastUserId = userId
      }
      if (userId) openOfflineCache(queryClient, userId)
      else wipeAllOfflineCaches()
      if (!changed && event === 'TOKEN_REFRESHED') {
        // Requests made while the old token was expired have failed.
        void queryClient.invalidateQueries({ predicate: (q) => q.state.status === 'error' })
      }
      setSession(session)
    })
    return () => {
      clearTimeout(openAnyway)
      data.subscription.unsubscribe()
    }
  }, [setSession])
}

export function useAuth() {
  const status = useAuthStore((s) => s.status)
  const session = useAuthStore((s) => s.session)
  return { status, session, user: session?.user ?? null }
}

export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchOwnProfile(user!.id),
    enabled: Boolean(user),
  })
}
