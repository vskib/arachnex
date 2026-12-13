-- ARACHNEX 0005: location submission, realtime and retention
--
-- Realtime design: clients subscribe to Postgres Changes on the private
-- channel circle:{id}:locations. Joining is authorized by the
-- realtime.messages policy (0003); in addition, Supabase Realtime checks
-- every change against member_locations' RLS for each subscriber, so a
-- member who leaves or stops sharing stops being delivered immediately.

-- ---------------------------------------------------------------------------
-- Plain lat/lng next to the PostGIS point, so API reads and realtime
-- payloads don't need to decode WKB.
-- ---------------------------------------------------------------------------
alter table public.member_locations
  add column latitude double precision
    generated always as (extensions.st_y(location::extensions.geometry)) stored,
  add column longitude double precision
    generated always as (extensions.st_x(location::extensions.geometry)) stored;

-- ---------------------------------------------------------------------------
-- submit_location
--   * owner = auth.uid(), never an argument
--   * written only to circles where the caller is active AND sharing is on
--   * validates ranges, NaN/Infinity and fix age
--   * never replaces a newer fix with an older one (out-of-order delivery)
--   * at most one accepted write per user per 5 s (serialized per user)
-- Returns {accepted, circles?, reason?, retry_after_ms?}; "not accepted"
-- is a normal outcome (e.g. too soon), not an error.
-- ---------------------------------------------------------------------------
create or replace function public.submit_location(
  p_latitude    double precision,
  p_longitude   double precision,
  p_accuracy_m  real,
  p_recorded_at timestamptz,
  p_speed_mps   real default null,
  p_heading     real default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_uid();
  v_min_gap  interval := interval '5 seconds';
  v_last     timestamptz;
  v_eligible integer;
  v_written  integer;
begin
  -- NaN compares equal to itself in Postgres, so test non-finite values explicitly.
  if p_latitude is null or p_longitude is null
     or p_latitude in ('NaN', 'Infinity', '-Infinity') or p_longitude in ('NaN', 'Infinity', '-Infinity')
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'Invalid coordinates' using errcode = 'AX422';
  end if;
  if p_accuracy_m is null or p_accuracy_m in ('NaN', 'Infinity') or p_accuracy_m not between 0 and 100000 then
    raise exception 'Invalid accuracy' using errcode = 'AX422';
  end if;
  if p_speed_mps is not null and (p_speed_mps = 'NaN' or p_speed_mps not between 0 and 343) then
    raise exception 'Invalid speed' using errcode = 'AX422';
  end if;
  if p_heading is not null and (p_heading = 'NaN' or p_heading < 0 or p_heading >= 360) then
    raise exception 'Invalid heading' using errcode = 'AX422';
  end if;
  if p_recorded_at is null or p_recorded_at > now() + interval '2 minutes' then
    raise exception 'Location time is in the future; check the device clock' using errcode = 'AX422';
  end if;
  if p_recorded_at < now() - interval '10 minutes' then
    raise exception 'Location fix is too old to share' using errcode = 'AX422';
  end if;

  -- Serialize this user's submissions so the rate limit can't be raced.
  perform pg_advisory_xact_lock(hashtextextended('arachnex:submit_location:' || v_uid::text, 0));

  select max(received_at) into v_last from public.member_locations where user_id = v_uid;
  if v_last is not null and v_last > now() - v_min_gap then
    return jsonb_build_object(
      'accepted', false,
      'reason', 'too_soon',
      'retry_after_ms', ceil(extract(epoch from (v_last + v_min_gap - now())) * 1000)::int
    );
  end if;

  select count(*) into v_eligible
    from public.location_shares s
    join public.circle_members m
      on m.circle_id = s.circle_id and m.user_id = s.user_id and m.status = 'active'
   where s.user_id = v_uid and s.enabled;

  if v_eligible = 0 then
    return jsonb_build_object('accepted', false, 'reason', 'not_sharing');
  end if;

  insert into public.member_locations
    (user_id, circle_id, location, accuracy_m, speed_mps, heading, recorded_at, received_at)
  select v_uid, s.circle_id,
         extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography,
         p_accuracy_m, p_speed_mps, p_heading, p_recorded_at, now()
    from public.location_shares s
    join public.circle_members m
      on m.circle_id = s.circle_id and m.user_id = s.user_id and m.status = 'active'
   where s.user_id = v_uid and s.enabled
  on conflict (user_id, circle_id) do update
     set location    = excluded.location,
         accuracy_m  = excluded.accuracy_m,
         speed_mps   = excluded.speed_mps,
         heading     = excluded.heading,
         recorded_at = excluded.recorded_at,
         received_at = excluded.received_at
   where public.member_locations.recorded_at < excluded.recorded_at;
  get diagnostics v_written = row_count;

  if v_written = 0 then
    return jsonb_build_object('accepted', false, 'reason', 'out_of_order');
  end if;
  return jsonb_build_object('accepted', true, 'circles', v_written);
end;
$$;

revoke all on function public.submit_location(double precision, double precision, real, timestamptz, real, real) from public, anon;
grant execute on function public.submit_location(double precision, double precision, real, timestamptz, real, real) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: publish location and sharing-status changes.
-- (RLS on these tables decides which subscriber receives each change.)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.member_locations, public.location_shares;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Retention: physically delete locations past the retention window.
-- RLS already hides them; this keeps no more data than necessary.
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
  delete from public.member_locations
   where received_at < now() - private.location_retention();
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function private.purge_expired_locations() from public;

-- Schedule hourly if pg_cron is enabled (Supabase: Integrations → Cron).
-- If it isn't enabled yet, see README "Location retention" to schedule later.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('arachnex-purge-locations', '17 * * * *', 'select private.purge_expired_locations()');
  end if;
end;
$$;
