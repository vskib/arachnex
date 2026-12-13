import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSupabase, isSupabaseConfigured } from '@/services/supabase'
import { fetchOwnProfile } from '@/services/auth'
import { queryClient } from '@/services/queryClient'
import { useAuthStore } from '@/stores/authStore'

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

    supabase.auth
      .getSession()
      .then(({ data }) => {
        lastUserId = data.session?.user.id ?? null
        setSession(data.session)
      })
      .catch((err: unknown) => {
        console.error('[auth] failed to restore session', err)
        setSession(null)
      })

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const userId = session?.user.id ?? null
      if (userId !== lastUserId) {
        queryClient.clear()
        lastUserId = userId
      }
      setSession(session)
    })
    return () => data.subscription.unsubscribe()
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
