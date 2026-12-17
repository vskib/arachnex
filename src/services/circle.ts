import { getSupabase } from './supabase'
import type { CircleMember, CircleSummary } from '@/types/circle'
import type { LocationShareRow, SharingMode } from '@/types/database'

export function sharingModeOf(share: Pick<LocationShareRow, 'enabled' | 'paused_at'> | undefined): SharingMode {
  if (!share) return 'off'
  if (share.enabled) return 'on'
  return share.paused_at ? 'paused' : 'off'
}

/** Circles the user is active in. RLS already limits rows to these. */
export async function listMyCircles(userId: string): Promise<CircleSummary[]> {
  const supabase = getSupabase()
  const { data: memberships, error } = await supabase
    .from('circle_members')
    .select('circle_id, role')
    .eq('user_id', userId)
    .eq('status', 'active')
  if (error) throw error
  if (memberships.length === 0) return []

  const { data: circles, error: circlesError } = await supabase
    .from('circles')
    .select('id, name, description')
    .in(
      'id',
      memberships.map((m) => m.circle_id),
    )
    .order('created_at', { ascending: true })
  if (circlesError) throw circlesError

  const roleById = new Map(memberships.map((m) => [m.circle_id, m.role]))
  return circles.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    myRole: roleById.get(c.id) ?? 'member',
  }))
}

const ROLE_ORDER = { owner: 0, admin: 1, member: 2 } as const

/** Active roster with profile and sharing status, owner first. */
export async function getCircleMembers(circleId: string): Promise<CircleMember[]> {
  const supabase = getSupabase()
  const [membersRes, sharesRes] = await Promise.all([
    supabase.from('circle_members').select('user_id, role, joined_at').eq('circle_id', circleId).eq('status', 'active'),
    // Every column, so a database without the newest one still works.
    supabase.from('location_shares').select('*').eq('circle_id', circleId),
  ])
  if (membersRes.error) throw membersRes.error
  if (sharesRes.error) throw sharesRes.error
  if (membersRes.data.length === 0) return []

  const { data: profiles, error } = await supabase
    .from('profiles')
    // Every column, so a database without the newest one still works.
    .select('*')
    .in(
      'id',
      membersRes.data.map((m) => m.user_id),
    )
  if (error) throw error

  const profileById = new Map(profiles.map((p) => [p.id, p]))
  const shareByUser = new Map(sharesRes.data.map((s) => [s.user_id, s]))

  return membersRes.data
    .map((m): CircleMember => {
      const p = profileById.get(m.user_id)
      const share = shareByUser.get(m.user_id)
      const sharing = sharingModeOf(share)
      return {
        userId: m.user_id,
        role: m.role,
        joinedAt: m.joined_at,
        displayName: p?.display_name ?? 'Unknown member',
        username: p?.username ?? '',
        avatarUrl: p?.avatar_url ?? null,
        avatarFrame: p?.avatar_frame ?? null,
        sharing,
        sharingChangedAt: sharing === 'on' ? (share?.started_at ?? null) : sharing === 'paused' ? (share?.paused_at ?? null) : null,
        announcesPlaces: share?.announce_places ?? false,
      }
    })
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.displayName.localeCompare(b.displayName))
}

/** The current user's sharing mode in every circle they're in. */
export async function getMySharing(userId: string): Promise<Record<string, SharingMode>> {
  const { data, error } = await getSupabase()
    .from('location_shares')
    .select('circle_id, enabled, paused_at')
    .eq('user_id', userId)
  if (error) throw error
  return Object.fromEntries(data.map((s) => [s.circle_id, sharingModeOf(s)]))
}

export async function createCircle(name: string, description?: string): Promise<string> {
  const { data, error } = await getSupabase().rpc('create_circle', {
    p_name: name,
    p_description: description ?? null,
  })
  if (error) throw error
  return data
}

export async function renameCircle(circleId: string, name: string): Promise<void> {
  const { data, error } = await getSupabase()
    .from('circles')
    .update({ name: name.trim() })
    .eq('id', circleId)
    .select('id')
  if (error) throw error
  // RLS turns an unauthorized update into "0 rows", not an error.
  if (data.length !== 1) throw { code: 'AX403', message: 'Not allowed' }
}

export async function leaveCircle(circleId: string): Promise<{ circleDeleted: boolean }> {
  const { data, error } = await getSupabase().rpc('leave_circle', { p_circle: circleId })
  if (error) throw error
  return { circleDeleted: Boolean((data as { circle_deleted?: boolean }).circle_deleted) }
}

export async function removeMember(circleId: string, userId: string): Promise<void> {
  const { error } = await getSupabase().rpc('remove_member', { p_circle: circleId, p_user: userId })
  if (error) throw error
}

export async function setMemberRole(circleId: string, userId: string, role: 'admin' | 'member'): Promise<void> {
  const { error } = await getSupabase().rpc('set_member_role', { p_circle: circleId, p_user: userId, p_role: role })
  if (error) throw error
}

export async function transferOwnership(circleId: string, userId: string): Promise<void> {
  const { error } = await getSupabase().rpc('transfer_ownership', { p_circle: circleId, p_user: userId })
  if (error) throw error
}

export async function setSharing(circleId: string, mode: SharingMode): Promise<SharingMode> {
  const { data, error } = await getSupabase().rpc('set_location_sharing', { p_circle: circleId, p_mode: mode })
  if (error) throw error
  return data as SharingMode
}
