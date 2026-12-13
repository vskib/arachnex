-- ARACHNEX 0013: places, with arrival and departure alerts. Needs 0012.
-- Safe to run more than once.
--
-- A circle saves places (Home, School). Someone who shares their location
-- with the circle can also choose to let it know when they arrive at or
-- leave one. Both choices are theirs, and both start switched off.
--
-- There is no history here either:
--   * the circle gets each person's latest arrival or departure only; the
--     next one replaces it, and it is hidden after 24 hours like a location
--   * it never goes into the activity feed
--   * pausing, stopping, leaving or switching the alerts off erases it
--
-- Arrivals are noticed here, when a location comes in, so it works for every
-- circle at once and no app has to work out where the others are.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.places (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  name       text not null,
  latitude   double precision not null,
  longitude  double precision not null,
  radius_m   integer not null,
  created_at timestamptz not null default now(),
  constraint places_name_length check (char_length(btrim(name)) between 1 and 40),
  constraint places_lat_range check (latitude between -90 and 90),
  constraint places_lng_range check (longitude between -180 and 180),
  constraint places_radius_range check (radius_m between 100 and 1000)
);
create index if not exists places_by_circle on public.places (circle_id, created_at);

-- One row per person per circle is what keeps this from being a history.
create table if not exists public.place_alerts (
  circle_id uuid not null,
  user_id   uuid not null,
  place_id  uuid not null references public.places (id) on delete cascade,
  kind      text not null,
  at        timestamptz not null default now(),
  primary key (circle_id, user_id),
  constraint place_alerts_membership_fk foreign key (circle_id, user_id)
    references public.circle_members (circle_id, user_id) on delete cascade,
  constraint place_alerts_kind_valid check (kind in ('arrived', 'left'))
);
create index if not exists place_alerts_by_place on public.place_alerts (place_id);

-- Whether someone was inside each place at their last location. Never readable
-- through the API; only used to notice a change.
create table if not exists private.place_presence (
  place_id uuid not null references public.places (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  inside   boolean not null,
  primary key (place_id, user_id)
);
create index if not exists place_presence_by_user on private.place_presence (user_id);
revoke all on private.place_presence from public, anon, authenticated;
alter table private.place_presence enable row level security;

-- The person's own choice, next to the one to share at all.
alter table public.location_shares add column if not exists announce_places boolean not null default false;

-- Whether this person wants to hear about others' arrivals.
alter table public.user_settings add column if not exists notify_places boolean not null default true;
grant insert (notify_places), update (notify_places) on public.user_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Who can read what
-- ---------------------------------------------------------------------------
revoke all on public.places, public.place_alerts from anon, authenticated;
grant select on public.places, public.place_alerts to authenticated;
alter table public.places enable row level security;
alter table public.place_alerts enable row level security;

drop policy if exists places_select_member on public.places;
create policy places_select_member on public.places
  for select to authenticated
  using (private.is_circle_member(circle_id));

-- The same conditions as for seeing the person's location.
drop policy if exists place_alerts_select on public.place_alerts;
create policy place_alerts_select on public.place_alerts
  for select to authenticated
  using (
    at > now() - private.location_retention()
    and private.can_view_location(circle_id, user_id)
  );

-- ---------------------------------------------------------------------------
-- Limits (0012's, plus places)
-- ---------------------------------------------------------------------------
create or replace function private.limits(p_key text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_key
    when 'circles_owned' then 10
    when 'members_per_circle' then 50
    when 'active_invitations_per_circle' then 20
    when 'invitation_misses' then 10 -- per 15 minutes
    when 'avatar_files' then 10
    when 'places_per_circle' then 20
  end
$$;

-- ---------------------------------------------------------------------------
-- add_place / remove_place. Both are in the activity feed, so nobody can
-- quietly mark somewhere. Any member can add one; its creator, or the circle
-- owner or an admin, can remove it.
-- ---------------------------------------------------------------------------
alter table public.activity_logs drop constraint if exists activity_logs_event_type_valid;
alter table public.activity_logs add constraint activity_logs_event_type_valid check (event_type in (
  'circle_created', 'member_joined', 'member_left', 'member_removed', 'owner_changed',
  'sharing_enabled', 'sharing_paused', 'sharing_stopped', 'check_in',
  'sos_created', 'sos_acknowledged', 'sos_resolved', 'sos_cancelled',
  'thread_tied', 'thread_extended', 'thread_checking', 'thread_released',
  'place_added', 'place_removed'
));

create or replace function public.add_place(
  p_circle    uuid,
  p_name      text,
  p_latitude  double precision,
  p_longitude double precision,
  p_radius_m  integer default 150
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_id   uuid;
begin
  if not private.is_active_member(p_circle, v_uid) then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  if char_length(v_name) not between 1 and 40 then
    raise exception 'Give the place a name of up to 40 characters' using errcode = 'AX422';
  end if;
  -- NaN sorts above every number, so it fails the range checks too.
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'Invalid coordinates' using errcode = 'AX422';
  end if;
  if p_radius_m is null or p_radius_m not between 100 and 1000 then
    raise exception 'The size must be between 100 and 1000 metres' using errcode = 'AX422';
  end if;
  perform private.lock_circle_limits(p_circle);
  if (select count(*) from public.places where circle_id = p_circle) >= private.limits('places_per_circle') then
    raise exception 'A circle can have 20 places. Remove one first' using errcode = 'AX429';
  end if;

  insert into public.places (circle_id, created_by, name, latitude, longitude, radius_m)
  values (p_circle, v_uid, v_name, p_latitude, p_longitude, p_radius_m)
  returning id into v_id;
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'place_added', jsonb_build_object('place_name', v_name));
  return v_id;
end;
$$;

create or replace function public.remove_place(p_place uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := private.require_uid();
  v_place public.places;
begin
  select * into v_place from public.places where id = p_place for update;
  -- Same error whether it doesn't exist or isn't yours to see.
  if v_place.id is null or not private.is_active_member(v_place.circle_id, v_uid) then
    raise exception 'Place not found' using errcode = 'AX404';
  end if;
  if v_place.created_by is distinct from v_uid and not private.is_circle_admin(v_place.circle_id) then
    raise exception 'Only the person who added it, or the circle owner or an admin, can remove a place'
      using errcode = 'AX403';
  end if;
  delete from public.places where id = p_place;
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_place.circle_id, v_uid, 'place_removed', jsonb_build_object('place_name', v_place.name));
end;
$$;

-- ---------------------------------------------------------------------------
-- set_place_alerts: only ever the caller's own.
-- ---------------------------------------------------------------------------
create or replace function public.set_place_alerts(p_circle uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := private.require_uid();
  v_share public.location_shares;
begin
  if p_on is null then
    raise exception 'Choose on or off' using errcode = 'AX422';
  end if;
  if not private.is_active_member(p_circle, v_uid) then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  select * into v_share from public.location_shares where circle_id = p_circle and user_id = v_uid for update;
  if p_on and not coalesce(v_share.enabled, false) then
    raise exception 'Share your location with this circle first' using errcode = 'AX409';
  end if;
  update public.location_shares set announce_places = p_on
   where id = v_share.id and announce_places is distinct from p_on;
end;
$$;

-- Stopping (also by leaving or being removed) takes the choice back. Joining
-- or sharing again later starts from "off".
create or replace function private.reset_place_choice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.enabled and new.paused_at is null then
    new.announce_places := false;
  end if;
  return new;
end;
$$;
drop trigger if exists location_shares_reset_place_choice on public.location_shares;
create trigger location_shares_reset_place_choice
  before insert or update on public.location_shares
  for each row execute function private.reset_place_choice();

-- Pausing, stopping or switching the alerts off erases what they left behind.
-- The next location then only sets a new starting point, without an alert.
create or replace function private.erase_place_trace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.place_alerts where circle_id = new.circle_id and user_id = new.user_id;
  delete from private.place_presence pr using public.places p
   where pr.place_id = p.id and p.circle_id = new.circle_id and pr.user_id = new.user_id;
  return null;
end;
$$;
drop trigger if exists location_shares_erase_place_trace on public.location_shares;
create trigger location_shares_erase_place_trace
  after update on public.location_shares
  for each row when (not (new.enabled and new.announce_places))
  execute function private.erase_place_trace();

-- ---------------------------------------------------------------------------
-- Noticing arrivals and departures
--   * the first location after switching on, or after a place is added, only
--     records where the person is
--   * leaving needs a clear margin, so GPS drift at the edge doesn't flap
--   * a location vaguer than the place is ignored
--   * driving past at over 30 km/h isn't an arrival
-- ---------------------------------------------------------------------------
create or replace function private.notice_place_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_accuracy double precision := coalesce(new.accuracy_m, 0);
  v_place    record;
  v_inside   boolean;
  v_changed  uuid;
  v_kind     text;
begin
  if not exists (select 1 from public.location_shares
                  where circle_id = new.circle_id and user_id = new.user_id and enabled and announce_places) then
    return null;
  end if;

  -- Nearest last: going straight from one place to another reads as arriving.
  for v_place in
    select p.id, p.radius_m, pr.inside as was,
           extensions.st_distance(
             new.location,
             extensions.st_setsrid(extensions.st_makepoint(p.longitude, p.latitude), 4326)::extensions.geography
           ) as distance
      from public.places p
      left join private.place_presence pr on pr.place_id = p.id and pr.user_id = new.user_id
     where p.circle_id = new.circle_id
     order by distance desc
  loop
    continue when v_accuracy > v_place.radius_m;
    v_inside := case
      when v_place.distance <= v_place.radius_m then true
      when v_place.was is null or v_place.distance > v_place.radius_m + greatest(50, v_accuracy) then false
      else v_place.was
    end;
    continue when v_inside is not distinct from v_place.was;
    continue when v_inside and v_place.was is not null and coalesce(new.speed_mps, 0) > 8.4;

    insert into private.place_presence (place_id, user_id, inside) values (v_place.id, new.user_id, v_inside)
    on conflict (place_id, user_id) do update set inside = excluded.inside;
    if v_place.was is not null then
      v_changed := v_place.id;
      v_kind := case when v_inside then 'arrived' else 'left' end;
    end if;
  end loop;

  if v_changed is not null then
    insert into public.place_alerts (circle_id, user_id, place_id, kind, at)
    values (new.circle_id, new.user_id, v_changed, v_kind, now())
    on conflict (circle_id, user_id) do update
      set place_id = excluded.place_id, kind = excluded.kind, at = excluded.at;
  end if;
  return null;
end;
$$;
drop trigger if exists member_locations_notice_place on public.member_locations;
create trigger member_locations_notice_place
  after insert or update of location on public.member_locations
  for each row execute function private.notice_place_change();

-- ---------------------------------------------------------------------------
-- Retention: the hourly purge now covers these too.
-- ---------------------------------------------------------------------------
create or replace function private.purge_expired_locations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.place_alerts where at < now() - private.location_retention();
  delete from public.member_locations
   where received_at < now() - private.location_retention();
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- ---------------------------------------------------------------------------
-- Realtime: its own channel, circle:{id}:places.
-- ---------------------------------------------------------------------------
create or replace function private.circle_id_from_topic(p_topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_topic ~ '^circle:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:(locations|activity|alerts|places)$'
      then split_part(p_topic, ':', 2)::uuid
  end
$$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'place_alerts') then
    alter publication supabase_realtime add table public.place_alerts;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.reset_place_choice(), private.erase_place_trace(), private.notice_place_change()
from public;
revoke all on function
  public.add_place(uuid, text, double precision, double precision, integer),
  public.remove_place(uuid),
  public.set_place_alerts(uuid, boolean)
from public, anon;
grant execute on function
  public.add_place(uuid, text, double precision, double precision, integer),
  public.remove_place(uuid),
  public.set_place_alerts(uuid, boolean)
to authenticated;
