import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { isSecretKey } from '@/utils/secretKey'

/**
 * The only Supabase credentials the browser ever sees are the project URL
 * and the anon (publishable) key. All authorization is enforced by RLS and
 * SECURITY DEFINER functions in the database, never by this client.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

/** The build already refuses these; this covers a bundle built some other way. */
function assertNotSecret(key: string) {
  if (isSecretKey(key)) {
    throw new Error(
      'VITE_SUPABASE_ANON_KEY contains a service-role or secret key. Never ship it to the browser; use the anon key.',
    )
  }
}

/** supabase-js's own default, spelled out because readStoredSession() needs it. */
const storageKey = url ? `sb-${new URL(url).hostname.split('.')[0]}-auth-token` : ''

/**
 * The session saved on this device, even if its access token has expired.
 * supabase-js reports "no session" when it can't renew an expired token
 * because the network is down, but leaves it in storage; it deletes it only
 * when the server rejects it or the user signs out.
 */
export function readStoredSession(): Session | null {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Session | null
    return stored?.refresh_token && stored.user?.id ? stored : null
  } catch {
    return null
  }
}

/** Replaces the saved session, for the one place that renews it without supabase-js (backgroundLocation). */
export function writeStoredSession(session: Session) {
  localStorage.setItem(storageKey, JSON.stringify(session))
}

export function supabaseConnection() {
  return { url: url!, anonKey: anonKey! }
}

/**
 * supabase-js's own check, except for password reset links: those must not
 * sign anyone in until the new password is saved (see ResetPassword).
 */
function detectSessionInUrl(_url: URL, params: Record<string, string>): boolean {
  if (params.type === 'recovery') return false
  return Boolean(params.access_token || params.error || params.error_description || params.error_code)
}

let client: SupabaseClient<Database> | null = null

export function getSupabase(): SupabaseClient<Database> {
  if (!url || !anonKey) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.')
  }
  if (!client) {
    assertNotSecret(anonKey)
    client = createClient<Database>(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl, storageKey },
    })
  }
  return client
}

/** A client with its own in-memory session, for work on an account other than the signed-in one. */
export function createDetachedClient(): SupabaseClient<Database> {
  return createClient<Database>(url!, anonKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `${storageKey}-detached-${crypto.randomUUID()}`,
    },
  })
}
