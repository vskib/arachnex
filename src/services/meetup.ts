import { getSupabase } from './supabase'
import type { MeetupStatus } from '@/types/database'

export interface Meetup {
  id: string
  createdBy: string
  name: string
  latitude: number
  longitude: number
  meetAt: string
  /** False until the database has had migration 0022: hide "running late". */
  canSayLate: boolean
  /** By user id. No entry means they haven't answered. */
  answers: Record<string, { status: MeetupStatus; arrivedAt: string | null; lateMinutes: number | null }>
}

export interface MeetupState {
  /** False while the database hasn't had migration 0021: hide the feature. */
  available: boolean
  meetup: Meetup | null
}

export async function getMeetup(circleId: string): Promise<MeetupState> {
  const supabase = getSupabase()
  const { data: row, error } = await supabase.from('meetups').select('*').eq('circle_id', circleId).maybeSingle()
  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return { available: false, meetup: null }
    throw error
  }
  if (!row) return { available: true, meetup: null }

  const answers = await supabase.from('meetup_responses').select('*').eq('meetup_id', row.id)
  if (answers.error) throw answers.error
  return {
    available: true,
    meetup: {
      id: row.id,
      createdBy: row.created_by,
      name: row.name,
      latitude: row.latitude,
      longitude: row.longitude,
      meetAt: row.meet_at,
      canSayLate: answers.data.some((a) => 'late_minutes' in a),
      answers: Object.fromEntries(
        answers.data.map((a) => [a.user_id, { status: a.status, arrivedAt: a.arrived_at, lateMinutes: a.late_minutes ?? null }]),
      ),
    },
  }
}

export interface NewMeetup {
  circleId: string
  name: string
  latitude: number
  longitude: number
  at: Date
}

export async function createMeetup(m: NewMeetup): Promise<void> {
  const { error } = await getSupabase().rpc('create_meetup', {
    p_circle: m.circleId,
    p_name: m.name,
    p_latitude: m.latitude,
    p_longitude: m.longitude,
    p_at: m.at.toISOString(),
  })
  if (error) throw error
}

export async function respondMeetup(id: string, status: MeetupStatus): Promise<void> {
  const { error } = await getSupabase().rpc('respond_meetup', { p_meetup: id, p_status: status })
  if (error) throw error
}

/** Null means on time again. */
export async function setMeetupLate(id: string, minutes: number | null): Promise<void> {
  const { error } = await getSupabase().rpc('set_meetup_late', { p_meetup: id, p_minutes: minutes })
  if (error) throw error
}

export async function cancelMeetup(id: string): Promise<void> {
  const { error } = await getSupabase().rpc('cancel_meetup', { p_meetup: id })
  if (error) throw error
}
