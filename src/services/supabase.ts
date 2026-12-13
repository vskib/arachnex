import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

/**
 * The only Supabase credentials the browser ever sees are the project URL
 * and the anon (publishable) key. All authorization is enforced by RLS and
 * SECURITY DEFINER functions in the database, never by this client.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

/** Guard against a service-role key being pasted into the frontend by mistake. */
function assertNotServiceRole(key: string) {
  try {
    const payload = JSON.parse(atob(key.split('.')[1] ?? '')) as { role?: string }
    if (payload.role === 'service_role') {
      throw new Error(
        'VITE_SUPABASE_ANON_KEY contains a service-role key. Never ship it to the browser; use the anon key.',
      )
    }
  } catch (err) {
    // New-style publishable keys (sb_publishable_...) are not JWTs; only rethrow our own error.
    if (err instanceof Error && err.message.includes('service-role')) throw err
  }
}

let client: SupabaseClient<Database> | null = null

export function getSupabase(): SupabaseClient<Database> {
  if (!url || !anonKey) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.')
  }
  if (!client) {
    assertNotServiceRole(anonKey)
    client = createClient<Database>(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  }
  return client
}
