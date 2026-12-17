-- ARACHNEX: battery level and charging state, sent with each shared location.
--
-- They live on member_locations, so who can see them, pausing, stopping and
-- the 24-hour expiry are the same as for the location.

alter table public.member_locations
  add column battery_pct smallint constraint member_locations_battery_range check (battery_pct between 0 and 100),
  add column charging    boolean;

-- Replaced, not overloaded: two submit_locations would be ambiguous to the
-- API. The new parameters have defaults, so older apps keep working.
drop function public.submit_location(double precision, double precision, real, timestamptz, real, real);

create or replace function public.submit_location(
  p_latitude    double precision,
  p_longitude   double precision,
  p_accuracy_m  real,
  p_recorded_at timestamptz,
  p_speed_mps   real default null,
  p_heading     real default null,
  p_battery     integer default null,
  p_charging    boolean default null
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
  -- A bad reading is dropped. Battery must never stop a location from being shared.
  v_battery  smallint := case when p_battery between 0 and 100 then p_battery end;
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
    (user_id, circle_id, location, accuracy_m, speed_mps, heading, battery_pct, charging, recorded_at, received_at)
  select v_uid, s.circle_id,
         extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography,
         p_accuracy_m, p_speed_mps, p_heading, v_battery, p_charging, p_recorded_at, now()
    from public.location_shares s
    join public.circle_members m
      on m.circle_id = s.circle_id and m.user_id = s.user_id and m.status = 'active'
   where s.user_id = v_uid and s.enabled
  on conflict (user_id, circle_id) do update
     set location    = excluded.location,
         accuracy_m  = excluded.accuracy_m,
         speed_mps   = excluded.speed_mps,
         heading     = excluded.heading,
         battery_pct = excluded.battery_pct,
         charging    = excluded.charging,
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

revoke all on function public.submit_location(double precision, double precision, real, timestamptz, real, real, integer, boolean) from public, anon;
grant execute on function public.submit_location(double precision, double precision, real, timestamptz, real, real, integer, boolean) to authenticated;

