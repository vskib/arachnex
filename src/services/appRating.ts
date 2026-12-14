import { getSupabase } from './supabase'
import type { AppRatingPublicRow, AppRatingRow } from '@/types/database'

export async function fetchPublicAppRatings(): Promise<AppRatingPublicRow[]> {
  const { data, error } = await getSupabase()
    .from('app_ratings_public')
    .select('masked_username,rating,updated_at')
    .order('updated_at', { ascending: false })
    .limit(12)
  if (error) throw error
  return data ?? []
}

export async function fetchOwnAppRating(userId: string): Promise<AppRatingRow | null> {
  const { data, error } = await getSupabase()
    .from('app_ratings')
    .select('user_id,rating,created_at,updated_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function saveOwnAppRating(userId: string, rating: number): Promise<void> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Choose a rating from 1 to 5')
  }
  const { error } = await getSupabase()
    .from('app_ratings')
    .upsert({ user_id: userId, rating }, { onConflict: 'user_id' })
  if (error) throw error
}
