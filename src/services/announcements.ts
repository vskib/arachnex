import { getSupabase } from './supabase'
import type { AnnouncementRow, AppFeedbackRow } from '@/types/database'

/** What the bell and the popup show. */
export interface DeveloperAnnouncement {
  id: string
  title: string
  message: string
  links: string[]
}

export const ANNOUNCEMENT_TITLE_MAX = 80
export const ANNOUNCEMENT_MESSAGE_MAX = 5000
export const ANNOUNCEMENT_LINKS_MAX = 5
const SHOWN_FOR_DAYS = 30

/** A short name for a link's button: its site. */
export function linkLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** The link if it's safe to open from the bell, else null. */
export function safeLink(url: string | null | undefined): string | null {
  return url && /^https:\/\/\S+$/.test(url) ? url : null
}

export async function amIDeveloper(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('am_i_developer')
  if (error) throw error
  return data === true
}

function toAnnouncement(row: AnnouncementRow): DeveloperAnnouncement {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    links: [row.url, ...(row.more_urls ?? [])].flatMap((u) => safeLink(u) ?? []),
  }
}

/** The pinned announcement, however old it is. */
export async function pinnedAnnouncement(): Promise<DeveloperAnnouncement | null> {
  const { data, error } = await getSupabase()
    .from('announcements')
    .select('*')
    .not('pinned_at', 'is', null)
    .order('pinned_at', { ascending: false })
    .limit(1)
  // 42703: no such column, because migration 0031 hasn't been run yet.
  if (error?.code === '42703') return null
  if (error) throw error
  const row = data?.[0]
  return row ? toAnnouncement(row) : null
}

export async function setAnnouncementPin(id: string, pinned: boolean): Promise<void> {
  const { error } = await getSupabase().rpc('set_announcement_pin', { p_id: id, p_pinned: pinned })
  if (error) throw error
}

/** The newest announcement from the last 30 days, for the bell. */
export async function latestAnnouncement(): Promise<DeveloperAnnouncement | null> {
  const since = new Date(Date.now() - SHOWN_FOR_DAYS * 86_400_000).toISOString()
  const { data, error } = await getSupabase()
    .from('announcements')
    // All columns, so this keeps working before migration 0029 adds more_urls.
    .select('*')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1)
  if (error) throw error
  const row = data?.[0]
  return row ? toAnnouncement(row) : null
}

export async function listAnnouncements(): Promise<AnnouncementRow[]> {
  const { data, error } = await getSupabase()
    .from('announcements')
    // All columns, so this keeps working before migration 0031 adds pinned_at.
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data ?? []
}

export async function sendAnnouncement(input: { title: string; message: string; links?: string[] }): Promise<string> {
  const [first, ...more] = (input.links ?? []).map((l) => l.trim()).filter(Boolean)
  const { data, error } = await getSupabase().rpc('send_announcement', {
    p_title: input.title.trim(),
    p_message: input.message.trim(),
    p_url: first ?? null,
    // Only sent when needed, so one link still works before migration 0029.
    ...(more.length > 0 && { p_more_urls: more }),
  })
  if (error) throw error
  return data as string
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const { error } = await getSupabase().rpc('delete_announcement', { p_id: id })
  if (error) throw error
}

export async function listFeedback(): Promise<AppFeedbackRow[]> {
  const { data, error } = await getSupabase().rpc('list_app_feedback')
  if (error) throw error
  return (data as AppFeedbackRow[] | null) ?? []
}
