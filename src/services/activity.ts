import { getSupabase } from './supabase'
import type { ActivityEntry, NotificationSettings } from '@/types/activity'
import type { ActivityEventType, ActivityLogRow } from '@/types/database'

export const ACTIVITY_PAGE_SIZE = 30
const NOTIFICATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

function toEntry(r: ActivityLogRow): ActivityEntry {
  const m = r.metadata
  return {
    id: r.id,
    circleId: r.circle_id,
    actorId: r.actor_id,
    type: r.event_type,
    metadata: m && typeof m === 'object' && !Array.isArray(m) ? m : {},
    createdAt: r.created_at,
  }
}

export interface ActivityCursor {
  createdAt: string
  id: string
}

/** One page of a circle's history, newest first. */
export async function listActivity(circleId: string, before: ActivityCursor | null): Promise<ActivityEntry[]> {
  let query = getSupabase()
    .from('activity_logs')
    .select('*')
    .eq('circle_id', circleId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(ACTIVITY_PAGE_SIZE)
  // Entries written in one transaction share a timestamp, so the id breaks ties.
  if (before) {
    query = query.or(
      `created_at.lt."${before.createdAt}",and(created_at.eq."${before.createdAt}",id.lt.${before.id})`,
    )
  }
  const { data, error } = await query
  if (error) throw error
  return data.map(toEntry)
}

export function notifiableTypes(s: NotificationSettings): ActivityEventType[] {
  return [
    'sos_created',
    'sos_acknowledged',
    'sos_resolved',
    'sos_cancelled',
    'thread_checking',
    ...(s.members ? (['member_joined', 'member_left', 'member_removed', 'owner_changed', 'member_role_changed'] as const) : []),
    ...(s.checkIns ? (['check_in', 'thread_tied', 'thread_extended', 'thread_released'] as const) : []),
    ...(s.sharing ? (['sharing_enabled', 'sharing_paused', 'sharing_stopped'] as const) : []),
    ...(s.places ? (['place_added', 'place_removed'] as const) : []),
  ]
}

/** Recent things other people did, across all of the user's circles. */
export async function listNotifications(userId: string, settings: NotificationSettings): Promise<ActivityEntry[]> {
  const { data, error } = await getSupabase()
    .from('activity_logs')
    .select('*')
    .in('event_type', notifiableTypes(settings))
    .or(`actor_id.is.null,actor_id.neq.${userId}`)
    .gt('created_at', new Date(Date.now() - NOTIFICATION_WINDOW_MS).toISOString())
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) throw error
  return data.map(toEntry)
}

export async function checkIn(circleId: string, note?: string): Promise<void> {
  const { error } = await getSupabase().rpc('check_in', { p_circle: circleId, p_note: note ?? null })
  if (error) throw error
}
