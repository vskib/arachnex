-- ARACHNEX 0003: authorization
--
-- Model:
--   * Reads go through RLS policies built on a few private helpers.
--   * Clients write directly to only two things: their own profile
--     (selected columns) and a circle's name/description (owner/admin).
--   * Every other write (circle creation, invitations, membership, sharing
--     consent, locations, SOS, activity) goes through SECURITY DEFINER
--     functions added in later phases, which derive the caller from
--     auth.uid() and validate everything in one transaction.
--   * Table privileges are trimmed so a missing policy fails closed.

-- ---------------------------------------------------------------------------
-- Helpers (private schema: usable by policies, not exposed by the API)
-- ---------------------------------------------------------------------------

-- How long a location stays visible after the server last received it.
-- Single source of truth for retention (decision: 24 hours).
create or replace function private.location_retention()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '24 hours' $$;

-- SECURITY DEFINER so the lookup itself isn't subject to circle_members'
-- own RLS (which would recurse). Marked STABLE so Postgres can cache it
-- per statement.
create or replace function private.is_active_member(p_circle uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.circle_members m
    where m.circle_id = p_circle
      and m.user_id = p_user
      and m.status = 'active'
  )
$$;

create or replace function private.is_circle_member(p_circle uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.is_active_member(p_circle, (select auth.uid())) $$;

create or replace function private.is_circle_admin(p_circle uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.circle_members m
    where m.circle_id = p_circle
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role in ('owner', 'admin')
  )
$$;

-- True when the caller and p_other are both active in at least one circle.
create or replace function private.shares_circle_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.circle_members mine
    join public.circle_members theirs on theirs.circle_id = mine.circle_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = p_other
      and theirs.status = 'active'
  )
$$;

-- The four location-visibility conditions from the spec (except expiry,
-- which the policy checks against the row itself):
--   1. viewer is an active member   2. owner is an active member
--   3. owner enabled sharing for this circle
create or replace function private.can_view_location(p_circle uuid, p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active_member(p_circle, (select auth.uid()))
     and private.is_active_member(p_circle, p_owner)
     and exists (
       select 1 from public.location_shares s
       where s.circle_id = p_circle
         and s.user_id = p_owner
         and s.enabled
     )
$$;

-- Parse "circle:{uuid}:{locations|activity|alerts}". Anything else -> null.
create or replace function private.circle_id_from_topic(p_topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_topic ~ '^circle:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:(locations|activity|alerts)$'
      then split_part(p_topic, ':', 2)::uuid
  end
$$;

revoke all on all functions in schema private from public;
grant execute on function
  private.location_retention(),
  private.is_circle_member(uuid),
  private.is_circle_admin(uuid),
  private.shares_circle_with(uuid),
  private.can_view_location(uuid, uuid),
  private.circle_id_from_topic(text),
  private.touch_updated_at()
to authenticated;
-- is_active_member takes an arbitrary user id; only other definer
-- functions (running as the owner) may call it.

-- The signup trigger runs as Supabase's auth role.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema private to supabase_auth_admin;
    grant execute on function private.handle_new_user() to supabase_auth_admin;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Table privileges: fail closed. anon gets nothing at all.
-- ---------------------------------------------------------------------------
revoke all on
  public.profiles, public.circles, public.circle_members, public.circle_invitations,
  public.location_shares, public.member_locations, public.activity_logs, public.sos_alerts
from anon, authenticated;

grant select on
  public.profiles, public.circles, public.circle_members, public.location_shares,
  public.member_locations, public.activity_logs, public.sos_alerts
to authenticated;

-- Invitations: admins may list them, but never read the token hash.
grant select (id, circle_id, created_by, expires_at, max_uses, uses, status, created_at)
  on public.circle_invitations to authenticated;

grant update (username, display_name, avatar_url) on public.profiles to authenticated;
grant update (name, description) on public.circles to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_invitations enable row level security;
alter table public.location_shares enable row level security;
alter table public.member_locations enable row level security;
alter table public.activity_logs enable row level security;
alter table public.sos_alerts enable row level security;

-- profiles: yourself, plus people you currently share a circle with.
-- No public directory: there is no other way to read a profile.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_circle_with(id));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- circles: visible only to active members; renamable by owner/admin.
create policy circles_select_member on public.circles
  for select to authenticated
  using (private.is_circle_member(id));

create policy circles_update_admin on public.circles
  for update to authenticated
  using (private.is_circle_admin(id))
  with check (private.is_circle_admin(id));

-- circle_members: active members see the active roster; anyone can see
-- their own row (so a removed user can see that they were removed).
create policy circle_members_select on public.circle_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (status = 'active' and private.is_circle_member(circle_id))
  );

-- circle_invitations: owner/admin only.
create policy circle_invitations_select_admin on public.circle_invitations
  for select to authenticated
  using (private.is_circle_admin(circle_id));

-- location_shares: your own consent rows, and fellow members' sharing
-- status (the "Sharing / Paused" badges), for circles you're active in.
create policy location_shares_select on public.location_shares
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_circle_member(circle_id)
  );

-- member_locations: your own, or someone who is sharing with a circle
-- you're both active in, and only while within the retention window.
create policy member_locations_select on public.member_locations
  for select to authenticated
  using (
    received_at > now() - private.location_retention()
    and (
      user_id = (select auth.uid())
      or private.can_view_location(circle_id, user_id)
    )
  );

create policy activity_logs_select_member on public.activity_logs
  for select to authenticated
  using (private.is_circle_member(circle_id));

create policy sos_alerts_select_member on public.sos_alerts
  for select to authenticated
  using (private.is_circle_member(circle_id));

-- ---------------------------------------------------------------------------
-- Realtime authorization (private Broadcast channels)
--
-- Clients join with { config: { private: true } }. Realtime checks these
-- policies on realtime.messages using the channel topic. Members may
-- receive; no client may send: events are published by database triggers
-- (added with each feature) only after the write has been authorized.
-- ---------------------------------------------------------------------------
create policy circle_channels_receive on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and private.is_circle_member(private.circle_id_from_topic((select realtime.topic())))
  );
