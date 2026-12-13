-- ARACHNEX 0015: threads that let go on arrival. Safe to run more than once.
-- Needs 0011 and 0013.
--
-- A thread can be headed for one of the circle's places. The first good
-- location inside it lets go of the thread. Choosing a place is consent for
-- that trip only: it doesn't need arrival alerts, and leaves none behind.
--
-- The activity entry says the thread let go by itself, so nobody takes it for
-- the person's own word, and never says where: that would be a history.

alter table public.safety_threads
  add column if not exists place_id uuid references public.places (id) on delete set null;
create index if not exists safety_threads_by_place on public.safety_threads (place_id) where place_id is not null;

-- ---------------------------------------------------------------------------
-- tie_thread: as in 0011, plus a destination. Apps that don't send one still
-- reach this function, so the old version has to go.
-- ---------------------------------------------------------------------------
drop function if exists public.tie_thread(uuid, int, text);
create or replace function public.tie_thread(p_circle uuid, p_minutes int, p_note text default null, p_place uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := private.require_uid();
  v_note  text := nullif(btrim(coalesce(p_note, '')), '');
  v_due   timestamptz;
  v_id    uuid;
  v_place public.places;
begin
  if not private.is_active_member(p_circle, v_uid) then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  if p_minutes is null or p_minutes not between 5 and 1440 then
    raise exception 'Pick a time between 5 minutes and 24 hours from now' using errcode = 'AX422';
  end if;
  if char_length(v_note) > 60 then
    raise exception 'Keep the place to 60 characters' using errcode = 'AX422';
  end if;
  if not exists (select 1 from public.circle_members
                  where circle_id = p_circle and status = 'active' and user_id <> v_uid) then
    raise exception 'No one else is in this circle yet, so there is nobody to tell' using errcode = 'AX409';
  end if;

  if p_place is not null then
    select * into v_place from public.places where id = p_place and circle_id = p_circle;
    if v_place.id is null then
      raise exception 'Place not found' using errcode = 'AX404';
    end if;
    if not exists (select 1 from public.location_shares
                    where circle_id = p_circle and user_id = v_uid and enabled) then
      raise exception 'Share your location with this circle first' using errcode = 'AX409';
    end if;
    -- Older than this, the app doesn't call a location live either.
    if exists (select 1 from public.member_locations l
                where l.circle_id = p_circle and l.user_id = v_uid
                  and l.received_at > now() - interval '5 minutes'
                  and private.is_inside_place(l.location, l.accuracy_m, v_place)) then
      raise exception 'You’re already at %', v_place.name using errcode = 'AX409';
    end if;
  end if;

  v_due := now() + make_interval(mins => p_minutes);
  insert into public.safety_threads (circle_id, created_by, note, due_at, place_id)
  values (p_circle, v_uid, v_note, v_due, p_place)
  on conflict (circle_id, created_by) do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'You already have a thread tied to this circle' using errcode = 'AX409';
  end if;

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'thread_tied',
          jsonb_strip_nulls(jsonb_build_object('due_at', v_due, 'note', v_note)));
  return v_id;
end;
$$;

-- A location vaguer than the place can't say whether someone is in it.
create or replace function private.is_inside_place(
  p_location extensions.geography, p_accuracy real, p_place public.places)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(p_accuracy, 0) <= p_place.radius_m
     and extensions.st_distance(
           p_location,
           extensions.st_setsrid(extensions.st_makepoint(p_place.longitude, p_place.latitude), 4326)::extensions.geography
         ) <= p_place.radius_m
$$;

-- ---------------------------------------------------------------------------
-- Letting go. Saying someone arrived when they didn't is the worst this can
-- do, so a location counts only if it was recorded after the thread was tied
-- and not while driving past (over 30 km/h, as in 0013).
-- ---------------------------------------------------------------------------
create or replace function private.release_thread_on_arrival()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread public.safety_threads;
begin
  if coalesce(new.speed_mps, 0) > 8.4 then
    return null;
  end if;

  delete from public.safety_threads t
   using public.places p
   where t.circle_id = new.circle_id and t.created_by = new.user_id and p.id = t.place_id
     and new.recorded_at >= t.created_at
     and exists (select 1 from public.location_shares s
                  where s.circle_id = new.circle_id and s.user_id = new.user_id and s.enabled)
     and private.is_inside_place(new.location, new.accuracy_m, p)
  returning t.* into v_thread;

  if v_thread.id is not null then
    insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
    values (v_thread.circle_id, v_thread.created_by, 'thread_released',
            jsonb_build_object('user_id', v_thread.created_by,
                               'display_name', private.display_name_of(v_thread.created_by),
                               'late', v_thread.due_at <= now(),
                               'auto', true));
  end if;
  return null;
end;
$$;
drop trigger if exists member_locations_release_thread on public.member_locations;
create trigger member_locations_release_thread
  after insert or update of location on public.member_locations
  for each row execute function private.release_thread_on_arrival();

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.is_inside_place(extensions.geography, real, public.places), private.release_thread_on_arrival()
from public;
revoke all on function public.tie_thread(uuid, int, text, uuid) from public, anon;
grant execute on function public.tie_thread(uuid, int, text, uuid) to authenticated;
