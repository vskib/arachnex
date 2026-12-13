import { getSupabase } from './supabase'
import type { SosAlert } from '@/types/activity'
import type { SosAlertRow } from '@/types/database'

/** Adds sender names and acknowledgments. RLS limits all of it to the user's circles. */
async function withPeople(rows: SosAlertRow[]): Promise<SosAlert[]> {
  if (rows.length === 0) return []
  const supabase = getSupabase()
  const { data: acks, error: acksError } = await supabase
    .from('sos_acknowledgments')
    .select('*')
    .in(
      'alert_id',
      rows.map((r) => r.id),
    )
    .order('acknowledged_at', { ascending: true })
  if (acksError) throw acksError

  const userIds = [...new Set([...rows.map((r) => r.created_by), ...acks.map((a) => a.user_id)])]
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .in('id', userIds)
  if (error) throw error
  const byId = new Map(profiles.map((p) => [p.id, p]))
  // Profiles of people who left the circle aren't readable any more.
  const nameOf = (id: string) => byId.get(id)?.display_name ?? 'Former member'

  return rows.map((r) => ({
    id: r.id,
    circleId: r.circle_id,
    senderId: r.created_by,
    senderName: nameOf(r.created_by),
    senderAvatarUrl: byId.get(r.created_by)?.avatar_url ?? null,
    status: r.status,
    location:
      r.latitude != null && r.longitude != null && r.location_received_at
        ? {
            latitude: r.latitude,
            longitude: r.longitude,
            accuracyM: r.accuracy_m,
            receivedAt: r.location_received_at,
          }
        : null,
    createdAt: r.created_at,
    closedAt: r.resolved_at,
    acknowledgments: acks
      .filter((a) => a.alert_id === r.id)
      .map((a) => ({ userId: a.user_id, name: nameOf(a.user_id), at: a.acknowledged_at })),
  }))
}

/** Open alerts in every circle the user is in, newest first. */
export async function listOpenAlerts(): Promise<SosAlert[]> {
  const { data, error } = await getSupabase()
    .from('sos_alerts')
    .select('*')
    .in('status', ['active', 'acknowledged'])
    .order('created_at', { ascending: false })
  if (error) throw error
  return withPeople(data)
}

export async function listClosedAlerts(circleId: string): Promise<SosAlert[]> {
  const { data, error } = await getSupabase()
    .from('sos_alerts')
    .select('*')
    .eq('circle_id', circleId)
    .in('status', ['resolved', 'cancelled'])
    .order('created_at', { ascending: false })
    .limit(10)
  if (error) throw error
  return withPeople(data)
}

export async function createSos(circleId: string): Promise<void> {
  const { error } = await getSupabase().rpc('create_sos', { p_circle: circleId })
  if (error) throw error
}

export async function acknowledgeSos(alertId: string): Promise<void> {
  const { error } = await getSupabase().rpc('acknowledge_sos', { p_alert: alertId })
  if (error) throw error
}

export async function closeSos(alertId: string, outcome: 'resolved' | 'cancelled'): Promise<void> {
  const { error } = await getSupabase().rpc('close_sos', { p_alert: alertId, p_outcome: outcome })
  if (error) throw error
}
