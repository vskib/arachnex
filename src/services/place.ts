import { getSupabase } from './supabase'
import type { Place, PlaceAlert } from '@/types/place'

export async function listPlaces(circleId: string): Promise<Place[]> {
  const { data, error } = await getSupabase()
    .from('places')
    .select('*')
    .eq('circle_id', circleId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data.map((p) => ({
    id: p.id,
    circleId: p.circle_id,
    createdBy: p.created_by,
    name: p.name,
    latitude: p.latitude,
    longitude: p.longitude,
    radiusM: p.radius_m,
  }))
}

/**
 * Everyone's latest arrival or departure, newest first, in every circle the
 * user is in. At most one per person and circle: the server keeps no others.
 */
export async function listPlaceAlerts(): Promise<PlaceAlert[]> {
  const supabase = getSupabase()
  const { data: rows, error } = await supabase.from('place_alerts').select('*').order('at', { ascending: false })
  if (error) throw error
  if (rows.length === 0) return []

  const [places, profiles] = await Promise.all([
    supabase.from('places').select('id, name').in('id', [...new Set(rows.map((r) => r.place_id))]),
    supabase.from('profiles').select('id, display_name').in('id', [...new Set(rows.map((r) => r.user_id))]),
  ])
  if (places.error) throw places.error
  if (profiles.error) throw profiles.error
  const placeName = new Map(places.data.map((p) => [p.id, p.name]))
  const userName = new Map(profiles.data.map((p) => [p.id, p.display_name]))

  return rows.flatMap((r) => {
    const name = placeName.get(r.place_id)
    if (name === undefined) return [] // removed a moment ago
    return {
      key: `${r.circle_id}:${r.user_id}:${r.at}`,
      circleId: r.circle_id,
      userId: r.user_id,
      userName: userName.get(r.user_id) ?? 'A member',
      placeId: r.place_id,
      placeName: name,
      kind: r.kind,
      at: r.at,
    }
  })
}

export interface NewPlace {
  circleId: string
  name: string
  latitude: number
  longitude: number
  radiusM: number
}

export async function addPlace(p: NewPlace): Promise<void> {
  const { error } = await getSupabase().rpc('add_place', {
    p_circle: p.circleId,
    p_name: p.name,
    p_latitude: p.latitude,
    p_longitude: p.longitude,
    p_radius_m: p.radiusM,
  })
  if (error) throw error
}

export async function removePlace(placeId: string): Promise<void> {
  const { error } = await getSupabase().rpc('remove_place', { p_place: placeId })
  if (error) throw error
}

/** Whether this circle hears when I arrive or leave. */
export async function setPlaceAlerts(circleId: string, on: boolean): Promise<void> {
  const { error } = await getSupabase().rpc('set_place_alerts', { p_circle: circleId, p_on: on })
  if (error) throw error
}
