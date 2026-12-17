import { getSupabase } from './supabase'
import { assertPinAccepted } from './threadPin'
import type { SafetyThread } from '@/types/activity'

/** Open threads in every circle the user is in, soonest due first. RLS limits it to those. */
export async function listThreads(): Promise<SafetyThread[]> {
  const supabase = getSupabase()
  const { data: rows, error } = await supabase.from('safety_threads').select('*').order('due_at', { ascending: true })
  if (error) throw error
  if (rows.length === 0) return []

  const ids = [...new Set(rows.flatMap((r) => (r.checking_by ? [r.created_by, r.checking_by] : [r.created_by])))]
  const placeIds = [...new Set(rows.flatMap((r) => r.place_id ?? []))]
  const [profiles, places] = await Promise.all([
    supabase.from('profiles').select('id, display_name, avatar_url').in('id', ids),
    placeIds.length > 0 ? supabase.from('places').select('id, name').in('id', placeIds) : { data: [], error: null },
  ])
  if (profiles.error) throw profiles.error
  if (places.error) throw places.error
  const byId = new Map(profiles.data.map((p) => [p.id, p]))
  const placeName = new Map(places.data.map((p) => [p.id, p.name]))
  const nameOf = (id: string) => byId.get(id)?.display_name ?? 'A member'

  return rows.map((r) => ({
    id: r.id,
    circleId: r.circle_id,
    ownerId: r.created_by,
    ownerName: nameOf(r.created_by),
    ownerAvatarUrl: byId.get(r.created_by)?.avatar_url ?? null,
    note: r.note,
    place: (r.place_id && placeName.get(r.place_id)) || null,
    tiedAt: r.created_at,
    dueAt: r.due_at,
    checkingBy: r.checking_by ? { userId: r.checking_by, name: nameOf(r.checking_by) } : null,
  }))
}

export interface NewThread {
  circleId: string
  minutes: number
  note?: string
  /** Let go by itself on reaching this saved place. */
  placeId?: string
}

/** Ties the thread and returns its id. */
export async function tieThread(input: NewThread): Promise<string> {
  const { data, error } = await getSupabase().rpc('tie_thread', {
    p_circle: input.circleId,
    p_minutes: input.minutes,
    p_note: input.note ?? null,
    // Left out when unused, so plain threads work without migration 0015.
    ...(input.placeId && { p_place: input.placeId }),
  })
  if (error) throw error
  return data
}

/** A late thread needs `pin`, if its owner has set one: without it this fails with AX423. */
export async function extendThread(input: { threadId: string; minutes: number; pin?: string }): Promise<void> {
  const { data, error } = await getSupabase().rpc('extend_thread', {
    p_thread: input.threadId,
    p_minutes: input.minutes,
    ...(input.pin && { p_pin: input.pin }),
  })
  if (error) throw error
  assertPinAccepted(data)
}

export async function checkOnThread(threadId: string): Promise<void> {
  const { error } = await getSupabase().rpc('check_on_thread', { p_thread: threadId })
  if (error) throw error
}

export async function releaseThread(threadId: string, pin?: string): Promise<void> {
  const { data, error } = await getSupabase().rpc('release_thread', { p_thread: threadId, ...(pin && { p_pin: pin }) })
  if (error) throw error
  assertPinAccepted(data)
}
