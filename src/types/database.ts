/**
 * Database types, hand-written to mirror supabase/migrations.
 * Row shapes MUST be `type` aliases, not interfaces: interfaces don't
 * satisfy Record<string, unknown>, and supabase-js then silently types
 * every query result as never.
 * Once a Supabase project is linked, replace with generated types:
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 */

export type CircleRole = 'owner' | 'admin' | 'member'
export type MemberStatus = 'active' | 'left' | 'removed'
export type InvitationStatus = 'active' | 'revoked' | 'exhausted'
export type SosStatus = 'active' | 'acknowledged' | 'resolved' | 'cancelled'
export type ActivityEventType =
  | 'circle_created'
  | 'member_joined'
  | 'member_left'
  | 'member_removed'
  | 'owner_changed'
  | 'member_role_changed'
  | 'sharing_enabled'
  | 'sharing_paused'
  | 'sharing_stopped'
  | 'check_in'
  | 'sos_created'
  | 'sos_acknowledged'
  | 'sos_resolved'
  | 'sos_cancelled'
  | 'thread_tied'
  | 'thread_extended'
  | 'thread_checking'
  | 'thread_released'
  | 'place_added'
  | 'place_removed'

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

interface Table<Row, Insert = Partial<Row>, Update = Partial<Row>> {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type ProfileRow = {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  avatar_frame: string
  created_at: string
  updated_at: string
}

export type CircleRow = {
  id: string
  name: string
  description: string | null
  created_by: string
  created_at: string
}

export type CircleMemberRow = {
  id: string
  circle_id: string
  user_id: string
  role: CircleRole
  status: MemberStatus
  joined_at: string
  /** Set while status is 'removed'; older invitations are refused. */
  removed_at: string | null
}

export type CircleInvitationRow = {
  id: string
  circle_id: string
  created_by: string
  token_hash: string
  code_hash: string | null
  expires_at: string
  max_uses: number
  uses: number
  status: InvitationStatus
  created_at: string
}

export type LocationShareRow = {
  id: string
  user_id: string
  circle_id: string
  enabled: boolean
  started_at: string | null
  /** Set while sharing is paused (location kept but hidden). */
  paused_at: string | null
  /** The person lets this circle know when they arrive at or leave its places. */
  announce_places: boolean
  updated_at: string
}

/** Derived from location_shares: on / paused / off. */
export type SharingMode = 'on' | 'paused' | 'off'


export type MemberLocationRow = {
  user_id: string
  circle_id: string
  /** PostGIS geography (WKB); use the generated latitude/longitude instead. */
  location: unknown
  /** Generated from location (read-only). */
  latitude: number | null
  longitude: number | null
  accuracy_m: number | null
  speed_mps: number | null
  heading: number | null
  recorded_at: string
  received_at: string
  battery_pct: number | null
  charging: boolean | null
}

export type ActivityLogRow = {
  id: string
  circle_id: string
  actor_id: string | null
  event_type: ActivityEventType
  metadata: Json
  created_at: string
}

export type SosAlertRow = {
  id: string
  circle_id: string
  created_by: string
  status: SosStatus
  latitude: number | null
  longitude: number | null
  accuracy_m: number | null
  /** When the server received the attached location; can predate the alert. */
  location_received_at: string | null
  created_at: string
  resolved_at: string | null
  closed_by: string | null
}

export type SosAcknowledgmentRow = {
  alert_id: string
  user_id: string
  circle_id: string
  acknowledged_at: string
}

/** Only open threads have a row; letting go deletes it. */
export type SafetyThreadRow = {
  id: string
  circle_id: string
  created_by: string
  note: string | null
  created_at: string
  due_at: string
  checking_by: string | null
  /** Missing on a database without migration 0015. */
  place_id?: string | null
}

export type ThreadRideRow = {
  thread_id: string
  plate: string | null
  photos: string[]
  updated_at: string
}

export type PlaceRow = {
  id: string
  circle_id: string
  created_by: string | null
  name: string
  latitude: number
  longitude: number
  radius_m: number
  created_at: string
}

/** One per person and circle: only the latest arrival or departure is kept. */
export type PlaceAlertRow = {
  circle_id: string
  user_id: string
  place_id: string
  kind: 'arrived' | 'left'
  at: string
}

export type AppRatingRow = {
  user_id: string
  rating: number
  feedback: string | null
  created_at: string
  updated_at: string
}

export type AppRatingPublicRow = {
  masked_username: string
  rating: number
  updated_at: string
}

export type AnnouncementRow = {
  id: string
  title: string
  message: string
  url: string | null
  more_urls?: string[]
  /** Set on the one announcement pinned in the bell. Missing before migration 0031. */
  pinned_at?: string | null
  created_at: string
}

export type AppFeedbackRow = {
  username: string
  rating: number
  feedback: string
  updated_at: string
}

export type UserSettingsRow = {
  user_id: string
  notify_members: boolean
  notify_check_ins: boolean
  notify_sharing: boolean
  notify_places: boolean
  notifications_seen_at: string | null
  updated_at: string
}

export type MeetupStatus = 'going' | 'cant_go' | 'arrived'

export type MeetupRow = {
  id: string
  circle_id: string
  created_by: string
  name: string
  latitude: number
  longitude: number
  meet_at: string
  created_at: string
}

export type MeetupResponseRow = {
  meetup_id: string
  circle_id: string
  user_id: string
  status: MeetupStatus
  arrived_at: string | null
  /** Missing until migration 0022 has run. */
  late_minutes?: number | null
  updated_at: string
}

export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow, never, Partial<Pick<ProfileRow, 'username' | 'display_name' | 'avatar_url' | 'avatar_frame'>>>
      circles: Table<CircleRow, Pick<CircleRow, 'name'> & Partial<Pick<CircleRow, 'description'>>>
      circle_members: Table<CircleMemberRow, never>
      circle_invitations: Table<CircleInvitationRow, never>
      location_shares: Table<LocationShareRow>
      member_locations: Table<MemberLocationRow, never, never>
      activity_logs: Table<ActivityLogRow, never, never>
      sos_alerts: Table<SosAlertRow, never, never>
      sos_acknowledgments: Table<SosAcknowledgmentRow, never, never>
      safety_threads: Table<SafetyThreadRow, never, never>
      thread_rides: Table<ThreadRideRow, never, never>
      places: Table<PlaceRow, never, never>
      place_alerts: Table<PlaceAlertRow, never, never>
      user_settings: Table<UserSettingsRow, Pick<UserSettingsRow, 'user_id'> & Partial<Omit<UserSettingsRow, 'updated_at'>>>
      app_ratings: Table<
        AppRatingRow,
        Pick<AppRatingRow, 'user_id' | 'rating'>,
        Partial<Pick<AppRatingRow, 'rating'>>
      >
      announcements: Table<AnnouncementRow, never, never>
      meetups: Table<MeetupRow, never, never>
      meetup_responses: Table<MeetupResponseRow, never, never>
    }
    Views: {
      app_ratings_public: Table<AppRatingPublicRow, never, never>
    }
    Functions: {
      save_app_rating: { Args: { p_rating: number; p_feedback?: string | null }; Returns: undefined }
      set_announcement_pin: { Args: { p_id: string; p_pinned: boolean }; Returns: undefined }
      am_i_developer: { Args: Record<string, never>; Returns: boolean }
      send_announcement: { Args: { p_title: string; p_message: string; p_url?: string | null; p_more_urls?: string[] }; Returns: string }
      delete_announcement: { Args: { p_id: string }; Returns: undefined }
      list_app_feedback: { Args: Record<string, never>; Returns: AppFeedbackRow[] }
      create_circle: { Args: { p_name: string; p_description?: string | null }; Returns: string }
      create_invitation: {
        Args: { p_circle: string; p_expires_in_hours?: number; p_max_uses?: number }
        Returns: Json
      }
      preview_invitation: { Args: { p_token: string }; Returns: Json }
      accept_invitation: { Args: { p_token: string }; Returns: Json }
      revoke_invitation: { Args: { p_invitation: string }; Returns: undefined }
      remove_member: { Args: { p_circle: string; p_user: string }; Returns: undefined }
      set_member_role: { Args: { p_circle: string; p_user: string; p_role: 'admin' | 'member' }; Returns: undefined }
      transfer_ownership: { Args: { p_circle: string; p_user: string }; Returns: undefined }
      leave_circle: { Args: { p_circle: string }; Returns: Json }
      set_location_sharing: { Args: { p_circle: string; p_mode: SharingMode }; Returns: string }
      submit_location: {
        Args: {
          p_latitude: number
          p_longitude: number
          p_accuracy_m: number
          p_recorded_at: string
          p_speed_mps?: number | null
          p_heading?: number | null
          p_battery?: number | null
          p_charging?: boolean | null
        }
        Returns: Json
      }
      check_in: { Args: { p_circle: string; p_note?: string | null }; Returns: string }
      create_sos: { Args: { p_circle: string }; Returns: Json }
      acknowledge_sos: { Args: { p_alert: string }; Returns: undefined }
      close_sos: { Args: { p_alert: string; p_outcome: 'resolved' | 'cancelled' }; Returns: undefined }
      tie_thread: {
        Args: { p_circle: string; p_minutes: number; p_note?: string | null; p_place?: string }
        Returns: string
      }
      set_thread_ride: {
        Args: { p_thread: string; p_plate?: string | null; p_photos?: string[] | null }
        Returns: undefined
      }
      extend_thread: { Args: { p_thread: string; p_minutes: number; p_pin?: string }; Returns: Json }
      has_thread_pin: { Args: Record<string, never>; Returns: boolean }
      set_thread_pin: {
        Args: { p_new: string | null; p_current?: string | null; p_password?: string | null }
        Returns: Json
      }
      check_on_thread: { Args: { p_thread: string }; Returns: undefined }
      release_thread: { Args: { p_thread: string; p_pin?: string }; Returns: Json }
      add_place: {
        Args: { p_circle: string; p_name: string; p_latitude: number; p_longitude: number; p_radius_m?: number }
        Returns: string
      }
      remove_place: { Args: { p_place: string }; Returns: undefined }
      create_meetup: {
        Args: { p_circle: string; p_name: string; p_latitude: number; p_longitude: number; p_at: string }
        Returns: string
      }
      respond_meetup: { Args: { p_meetup: string; p_status: MeetupStatus }; Returns: undefined }
      set_meetup_late: { Args: { p_meetup: string; p_minutes: number | null }; Returns: undefined }
      cancel_meetup: { Args: { p_meetup: string }; Returns: undefined }
      set_place_alerts: { Args: { p_circle: string; p_on: boolean }; Returns: undefined }
      save_push_subscription: { Args: { p_endpoint: string; p_p256dh: string; p_auth: string }; Returns: undefined }
      save_native_push: { Args: { p_token: string }; Returns: undefined }
      delete_push_subscription: { Args: { p_endpoint: string }; Returns: undefined }
      delete_account: { Args: { p_confirm_username: string }; Returns: undefined }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
