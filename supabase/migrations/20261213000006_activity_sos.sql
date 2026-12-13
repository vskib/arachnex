-- ARACHNEX 0006: activity feed, check-ins and SOS alerts
--
-- Same rules as 0004: every write is a SECURITY DEFINER function that takes
-- the caller from auth.uid(), re-checks membership, and does its related
-- writes in one transaction. Error codes are listed in 0004.
--
-- SOS lifecycle:  active -> acknowledged -> resolved | cancelled
--                 active ----------------> resolved | cancelled
--   * one open alert per person per circle
--   * carries the sender's latest location only if they share with that circle
--   * the location is erased when the alert closes

-- ---------------------------------------------------------------------------
-- Activity: snapshot the actor's name on every entry. Profiles of people who
-- left aren't readable any more, so the feed couldn't name them otherwise.
-- ---------------------------------------------------------------------------
create or replace function private.stamp_activity_actor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.actor_id is not null then
    new.metadata := new.metadata
      || jsonb_build_object('actor_name', private.display_name_of(new.actor_id));
  end if;
  return new;
end;
$$;
revoke all on function private.stamp_activity_actor() from public;

create trigger activity_logs_stamp_actor
  before insert on public.activity_logs
  for each row execute function private.stamp_activity_actor();

-- ---------------------------------------------------------------------------
-- check_in: "I'm OK", with an optional short note. Never includes a location.
-- ---------------------------------------------------------------------------
create or replace function public.check_in(p_circle uuid, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_uid();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id   uuid;
begin
  if not private.is_active_member(p_circle, v_uid) then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  if v_note is not null and char_length(v_note) > 140 then
    raise exception 'Keep the note to 140 characters' using errcode = 'AX422';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('arachnex:check_in:' || v_uid::text, 0));
  if exists (select 1 from public.activity_logs
              where circle_id = p_circle and actor_id = v_uid
                and event_type = 'check_in' and created_at > now() - interval '30 seconds') then
    raise exception 'You just checked in. Wait a moment before checking in again' using errcode = 'AX429';
  end if;

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'check_in',
          case when v_note is null then '{}'::jsonb else jsonb_build_object('note', v_note) end)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- SOS schema additions
-- ---------------------------------------------------------------------------
alter table public.sos_alerts
  -- When the server received the location the alert carries. It can be older
  -- than the alert, and the UI must say so.
  add column location_received_at timestamptz,
  add column accuracy_m real,
  add column closed_by uuid references public.profiles (id) on delete set null,
  add constraint sos_alerts_location_time_pair check ((latitude is null) = (location_received_at is null)),
  -- Data minimisation: a closed alert holds no location.
  add constraint sos_alerts_closed_without_location check (
    status in ('active', 'acknowledged') or (latitude is null and location_received_at is null and accuracy_m is null)
  );

create unique index sos_alerts_one_open_per_sender
  on public.sos_alerts (circle_id, created_by)
  where status in ('active', 'acknowledged');

-- Who acknowledged an alert, so the sender knows who has seen it.
create table public.sos_acknowledgments (
  alert_id        uuid not null references public.sos_alerts (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  circle_id       uuid not null references public.circles (id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (alert_id, user_id)
);
create index sos_acknowledgments_by_circle on public.sos_acknowledgments (circle_id);

revoke all on public.sos_acknowledgments from anon, authenticated;
grant select on public.sos_acknowledgments to authenticated;
alter table public.sos_acknowledgments enable row level security;
create policy sos_acknowledgments_select_member on public.sos_acknowledgments
  for select to authenticated
  using (private.is_circle_member(circle_id));

-- ---------------------------------------------------------------------------
-- create_sos. Calling it again while your alert is open returns the open
-- alert, so a double tap or a retry on a bad connection is harmless.
-- ---------------------------------------------------------------------------
create or replace function public.create_sos(p_circle uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_loc public.member_locations;
  v_id  uuid;
begin
  if not private.is_active_member(p_circle, v_uid) then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  if not exists (select 1 from public.circle_members
                  where circle_id = p_circle and status = 'active' and user_id <> v_uid) then
    raise exception 'No one else is in this circle yet, so there is nobody to alert' using errcode = 'AX409';
  end if;

  -- Only a location the sender currently shares with this circle.
  select l.* into v_loc
    from public.member_locations l
    join public.location_shares s on s.circle_id = l.circle_id and s.user_id = l.user_id and s.enabled
   where l.circle_id = p_circle and l.user_id = v_uid
     and l.received_at > now() - private.location_retention();

  insert into public.sos_alerts (circle_id, created_by, latitude, longitude, accuracy_m, location_received_at)
  values (p_circle, v_uid, v_loc.latitude, v_loc.longitude, v_loc.accuracy_m, v_loc.received_at)
  on conflict (circle_id, created_by) where status in ('active', 'acknowledged') do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.sos_alerts
     where circle_id = p_circle and created_by = v_uid and status in ('active', 'acknowledged');
    return jsonb_build_object('id', v_id, 'already_active', true);
  end if;

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'sos_created', jsonb_build_object('alert_id', v_id));

  return jsonb_build_object('id', v_id, 'already_active', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- acknowledge_sos: any other member; repeating it is harmless
-- ---------------------------------------------------------------------------
create or replace function public.acknowledge_sos(p_alert uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := private.require_uid();
  v_alert public.sos_alerts;
begin
  select * into v_alert from public.sos_alerts where id = p_alert for update;
  -- Same error whether it doesn't exist or isn't yours to see.
  if v_alert.id is null or not private.is_active_member(v_alert.circle_id, v_uid) then
    raise exception 'Alert not found' using errcode = 'AX404';
  end if;
  if v_alert.created_by = v_uid then
    raise exception 'You can''t acknowledge your own alert' using errcode = 'AX409';
  end if;
  if v_alert.status not in ('active', 'acknowledged') then
    raise exception 'This alert has already been closed' using errcode = 'AX409';
  end if;

  insert into public.sos_acknowledgments (alert_id, user_id, circle_id)
  values (p_alert, v_uid, v_alert.circle_id)
  on conflict do nothing;
  if not found then
    return;
  end if;

  update public.sos_alerts set status = 'acknowledged' where id = p_alert;
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_alert.circle_id, v_uid, 'sos_acknowledged',
          jsonb_build_object('alert_id', p_alert, 'sender_name', private.display_name_of(v_alert.created_by)));
end;
$$;

-- ---------------------------------------------------------------------------
-- close_sos(alert, 'resolved' | 'cancelled')
--   sender: either. Owner/admin: resolve only (the sender's phone may be
--   dead), so "cancelled" always means the sender said it was a false alarm.
-- ---------------------------------------------------------------------------
create or replace function public.close_sos(p_alert uuid, p_outcome text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := private.require_uid();
  v_alert public.sos_alerts;
begin
  if p_outcome is null or p_outcome not in ('resolved', 'cancelled') then
    raise exception 'Outcome must be resolved or cancelled' using errcode = 'AX422';
  end if;
  select * into v_alert from public.sos_alerts where id = p_alert for update;
  if v_alert.id is null or not private.is_active_member(v_alert.circle_id, v_uid) then
    raise exception 'Alert not found' using errcode = 'AX404';
  end if;
  if v_alert.created_by <> v_uid
     and not (p_outcome = 'resolved' and private.is_circle_admin(v_alert.circle_id)) then
    raise exception 'Only the sender, or the circle owner or an admin, can close this alert' using errcode = 'AX403';
  end if;
  if v_alert.status not in ('active', 'acknowledged') then
    raise exception 'This alert has already been closed' using errcode = 'AX409';
  end if;

  update public.sos_alerts
     set status = p_outcome, resolved_at = now(), closed_by = v_uid,
         latitude = null, longitude = null, accuracy_m = null, location_received_at = null
   where id = p_alert;

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_alert.circle_id, v_uid, 'sos_' || p_outcome,
          jsonb_build_object('alert_id', p_alert, 'sender_name', private.display_name_of(v_alert.created_by)));
end;
$$;

-- ---------------------------------------------------------------------------
-- Leaving or being removed also closes that person's open alert there, so no
-- alert (or its location) is left that its sender can no longer reach.
-- ---------------------------------------------------------------------------
create or replace function private.detach_member(p_circle uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.location_shares
     set enabled = false, started_at = null, paused_at = null
   where circle_id = p_circle and user_id = p_user;
  delete from public.member_locations where circle_id = p_circle and user_id = p_user;
  update public.circle_invitations
     set status = 'revoked'
   where circle_id = p_circle and created_by = p_user and status = 'active';
  update public.sos_alerts
     set status = 'cancelled', resolved_at = now(),
         latitude = null, longitude = null, accuracy_m = null, location_received_at = null
   where circle_id = p_circle and created_by = p_user and status in ('active', 'acknowledged');
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  public.check_in(uuid, text),
  public.create_sos(uuid),
  public.acknowledge_sos(uuid),
  public.close_sos(uuid, text)
from public, anon;
grant execute on function
  public.check_in(uuid, text),
  public.create_sos(uuid),
  public.acknowledge_sos(uuid),
  public.close_sos(uuid, text)
to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: circle:{id}:activity and circle:{id}:alerts carry Postgres
-- Changes for these tables. Their RLS decides who receives each change.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime
      add table public.activity_logs, public.sos_alerts, public.sos_acknowledgments;
  end if;
end;
$$;
