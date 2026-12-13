import { getSupabase } from './supabase'
import type { SafetyThread } from '@/types/activity'

/** Open threads in every circle the user is in, soonest due first. RLS limits it to those. */
export async function listThreads(): Promise<SafetyThread[]> {
  const supabase = getSupabase()
  const { data: rows, error } = await supabase.from('safety_threads').select('*').order('due_at', { ascending: true })
  if (error) throw error
  if (rows.length === 0) return []

  const ids = [...new Set(rows.flatMap((r) => (r.checking_by ? [r.created_by, r.checking_by] : [r.created_by])))]
  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .in('id', ids)
  if (profilesError) throw profilesError
  const byId = new Map(profiles.map((p) => [p.id, p]))
  const nameOf = (id: string) => byId.get(id)?.display_name ?? 'A member'

  return rows.map((r) => ({
    id: r.id,
    circleId: r.circle_id,
    ownerId: r.created_by,
    ownerName: nameOf(r.created_by),
    ownerAvatarUrl: byId.get(r.created_by)?.avatar_url ?? null,
    note: r.note,
    tiedAt: r.created_at,
    dueAt: r.due_at,
    checkingBy: r.checking_by ? { userId: r.checking_by, name: nameOf(r.checking_by) } : null,
  }))
}

export async function tieThread(input: { circleId: string; minutes: number; note?: string }): Promise<void> {
  const { error } = await getSupabase().rpc('tie_thread', {
    p_circle: input.circleId,
    p_minutes: input.minutes,
    p_note: input.note ?? null,
  })
  if (error) throw error
}

export async function extendThread(input: { threadId: string; minutes: number }): Promise<void> {
  const { error } = await getSupabase().rpc('extend_thread', { p_thread: input.threadId, p_minutes: input.minutes })
  if (error) throw error
}

export async function checkOnThread(threadId: string): Promise<void> {
  const { error } = await getSupabase().rpc('check_on_thread', { p_thread: threadId })
  if (error) throw error
}

export async function releaseThread(threadId: string): Promise<void> {
  const { error } = await getSupabase().rpc('release_thread', { p_thread: threadId })
  if (error) throw error
}
