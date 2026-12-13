/**
 * Compile-time guard, never executed. If the Database type stops
 * satisfying supabase-js's schema shape, query results silently become
 * `never`. Reading a property off `never` is a type error, so `npm run
 * typecheck` fails here instead of the app quietly losing type safety.
 */
import { getSupabase } from '@/services/supabase'

export async function databaseTypeGuard() {
  const supabase = getSupabase()
  const profiles = await supabase.from('profiles').select('id, username')
  const members = await supabase.from('circle_members').select('role')
  const shares = await supabase.from('location_shares').select('paused_at')
  const circleId: string = await supabase.rpc('create_circle', { p_name: 'x' }).then((r) => r.data ?? '')
  const checks: Array<string | null | undefined> = [
    profiles.data?.[0]?.username,
    members.data?.[0]?.role,
    shares.data?.[0]?.paused_at,
    circleId,
  ]
  return checks
}
