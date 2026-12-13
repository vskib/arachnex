import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/hooks/useAuth'
import Landing from '@/pages/Landing'
import { LoadingScreen } from '@/components/brand/LoadingScreen'
import { safeRedirect } from '@/utils/validation'
import { parseTokenFromHash, readPendingInvite, savePendingInvite } from '@/services/invitation'

export interface RedirectState {
  /** Where to return after sign-in, including any #hash (invitation tokens). */
  from?: string
  /** Signed in as this user and adding another account, so don't send them away yet. */
  addingFrom?: string
}

/**
 * Only signed-in users pass. Others see the landing page at "/", and from
 * anywhere else go to /login and come back afterwards.
 */
export function ProtectedRoute() {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <LoadingScreen />
  if (status === 'signed_out') {
    if (location.pathname === '/') return <Landing />
    // Keep an invitation through sign-up and email confirmation, which may
    // finish in another tab where this URL's #token is no longer present.
    const token = location.pathname === '/invite' ? parseTokenFromHash(location.hash) : null
    if (token) savePendingInvite(token)
    const from = location.pathname + location.search + location.hash
    return <Navigate to="/login" replace state={{ from } satisfies RedirectState} />
  }
  // Switching accounts starts the app afresh: no state, subscription or
  // location tracking carries over from the previous person.
  return <Outlet key={user?.id} />
}

/** Sign-in pages: a signed-in user is sent on to where they were going. */
export function GuestRoute() {
  const { status, user } = useAuth()
  const location = useLocation()
  const { from, addingFrom } = (location.state as RedirectState | null) ?? {}

  if (status === 'loading') return <LoadingScreen />
  if (status === 'signed_in' && !(addingFrom && addingFrom === user?.id)) {
    const target = from ? safeRedirect(from) : readPendingInvite() ? '/invite' : '/'
    return <Navigate to={target} replace />
  }
  return <Outlet />
}
