import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'

export type AuthStatus = 'loading' | 'signed_in' | 'signed_out'

interface AuthState {
  status: AuthStatus
  session: Session | null
  setSession: (session: Session | null) => void
  reset: () => void
}

/**
 * Holds only the Supabase session. Profile and other server data live in
 * TanStack Query so there is one source of truth for fetched data.
 * Not persisted: supabase-js already persists the session itself.
 */
export const useAuthStore = create<AuthState>((set) => ({
  status: 'loading',
  session: null,
  setSession: (session) => set({ session, status: session ? 'signed_in' : 'signed_out' }),
  reset: () => set({ session: null, status: 'signed_out' }),
}))
