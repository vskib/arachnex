-- ARACHNEX 0002: core schema
--
-- Integrity rules live in the database (CHECKs, FKs, partial unique
-- indexes) so they hold no matter which code path writes the data.

-- ---------------------------------------------------------------------------
-- Shared trigger: maintain updated_at
-- ---------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one per auth user, created by trigger at signup
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null,
  display_name text not null,
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$'),
  constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 50),
  constraint profiles_avatar_https check (avatar_url is null or avatar_url ~ '^https://')
);
create unique index profiles_username_key on public.profiles (username);

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Creates the profile from signup metadata in the same transaction as the
-- auth user, so an invalid or taken username fails the whole signup.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_display  text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
begin
  if v_display = '' then
    v_display := v_username;
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, v_username, v_display);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- circles
-- ---------------------------------------------------------------------------
create table public.circles (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  -- Nullable so deleting the creator's account doesn't delete the circle
  -- for everyone else; ownership is tracked in circle_members.
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint circles_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint circles_description_length check (description is null or char_length(description) <= 280)
);

-- ---------------------------------------------------------------------------
-- circle_members
-- ---------------------------------------------------------------------------
create table public.circle_members (
  id        uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      text not null default 'member',
  status    text not null default 'active',
  joined_at timestamptz not null default now(),
  constraint circle_members_role_valid check (role in ('owner', 'admin', 'member')),
  constraint circle_members_status_valid check (status in ('active', 'left', 'removed')),
  constraint circle_members_circle_user_key unique (circle_id, user_id)
);
-- Exactly one active owner per circle.
create unique index circle_members_one_owner
  on public.circle_members (circle_id)
  where role = 'owner' and status = 'active';
-- "Which circles am I in?" is the hot path for every RLS check.
create index circle_members_active_by_user
  on public.circle_members (user_id, circle_id)
  where status = 'active';

-- ---------------------------------------------------------------------------
-- circle_invitations: only the SHA-256 of the token is stored
-- ---------------------------------------------------------------------------
create table public.circle_invitations (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  token_hash bytea not null,
  expires_at timestamptz not null,
  max_uses   integer not null default 1,
  uses       integer not null default 0,
  status     text not null default 'active',
  created_at timestamptz not null default now(),
  constraint circle_invitations_token_hash_key unique (token_hash),
  constraint circle_invitations_token_hash_len check (octet_length(token_hash) = 32),
  constraint circle_invitations_max_uses_range check (max_uses between 1 and 50),
  constraint circle_invitations_uses_range check (uses between 0 and max_uses),
  constraint circle_invitations_status_valid check (status in ('active', 'revoked', 'exhausted')),
  constraint circle_invitations_expiry_after_creation check (expires_at > created_at),
  constraint circle_invitations_expiry_max check (expires_at <= created_at + interval '30 days')
);
create index circle_invitations_by_circle on public.circle_invitations (circle_id, created_at desc);

-- ---------------------------------------------------------------------------
-- location_shares: explicit, per-circle consent. Default is OFF.
-- ---------------------------------------------------------------------------
create table public.location_shares (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null,
  circle_id  uuid not null,
  enabled    boolean not null default false,
  started_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint location_shares_user_circle_key unique (user_id, circle_id),
  -- Consent can only exist for an actual membership, and goes with it.
  constraint location_shares_membership_fk foreign key (circle_id, user_id)
    references public.circle_members (circle_id, user_id) on delete cascade,
  constraint location_shares_started_when_enabled check (not enabled or started_at is not null)
);

create trigger location_shares_touch_updated_at
  before update on public.location_shares
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- member_locations: latest location per user per circle (no history)
-- ---------------------------------------------------------------------------
create table public.member_locations (
  user_id     uuid not null,
  circle_id   uuid not null,
  location    extensions.geography(point, 4326) not null,
  accuracy_m  real,
  speed_mps   real,
  heading     real,
  recorded_at timestamptz not null, -- GPS fix time, from the device
  received_at timestamptz not null default now(), -- server receipt time
  primary key (user_id, circle_id),
  constraint member_locations_membership_fk foreign key (circle_id, user_id)
    references public.circle_members (circle_id, user_id) on delete cascade,
  constraint member_locations_accuracy_range check (accuracy_m is null or (accuracy_m >= 0 and accuracy_m <= 100000)),
  constraint member_locations_speed_range check (speed_mps is null or (speed_mps >= 0 and speed_mps <= 343)),
  constraint member_locations_heading_range check (heading is null or (heading >= 0 and heading < 360))
);
create index member_locations_by_circle on public.member_locations (circle_id, received_at desc);

-- ---------------------------------------------------------------------------
-- activity_logs: written only by server functions/triggers
-- ---------------------------------------------------------------------------
create table public.activity_logs (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  event_type text not null,
  metadata   jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint activity_logs_event_type_valid check (event_type in (
    'circle_created', 'member_joined', 'member_left', 'member_removed',
    'sharing_enabled', 'sharing_paused', 'sharing_stopped', 'check_in',
    'sos_created', 'sos_acknowledged', 'sos_resolved', 'sos_cancelled'
  )),
  constraint activity_logs_metadata_object check (jsonb_typeof(metadata) = 'object')
);
create index activity_logs_by_circle on public.activity_logs (circle_id, created_at desc);

-- ---------------------------------------------------------------------------
-- sos_alerts
-- ---------------------------------------------------------------------------
create table public.sos_alerts (
  id          uuid primary key default gen_random_uuid(),
  circle_id   uuid not null references public.circles (id) on delete cascade,
  created_by  uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'active',
  latitude    double precision,
  longitude   double precision,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  constraint sos_alerts_status_valid check (status in ('active', 'acknowledged', 'resolved', 'cancelled')),
  constraint sos_alerts_coords_pair check ((latitude is null) = (longitude is null)),
  constraint sos_alerts_lat_range check (latitude is null or latitude between -90 and 90),
  constraint sos_alerts_lng_range check (longitude is null or longitude between -180 and 180),
  constraint sos_alerts_resolved_consistent check ((status in ('resolved', 'cancelled')) = (resolved_at is not null))
);
create index sos_alerts_open_by_circle
  on public.sos_alerts (circle_id, created_at desc)
  where status in ('active', 'acknowledged');
