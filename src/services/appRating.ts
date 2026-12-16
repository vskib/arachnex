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
    .select('user_id,rating,feedback,created_at,updated_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data
}

export const FEEDBACK_MAX = 500

export async function saveOwnAppRating(_userId: string, rating: number, feedback?: string | null): Promise<void> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Choose a rating from 1 to 5')
  }
  // Left out, the saved feedback is kept; '' clears it.
  const text = feedback == null ? undefined : feedback.trim()
  if (text && text.length > FEEDBACK_MAX) throw new Error(`Keep feedback to ${FEEDBACK_MAX} characters`)
  const { error } = await getSupabase()
    .rpc('save_app_rating', text === undefined ? { p_rating: rating } : { p_rating: rating, p_feedback: text })
  if (error) throw error
}
