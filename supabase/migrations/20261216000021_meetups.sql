-- ARACHNEX 0021: meet-up points. Needs 0020. Safe to run more than once.
--
-- Someone in a circle drops a pin with a time. The others say whether they're
-- going, and are marked as arrived when they get there.
--
--   * one meet-up per circle at a time
--   * hidden from 3 hours after its time, and deleted by the hourly purge
--   * arriving is noticed only for someone who said they're going, who shares
--     their location with the circle, from 2 hours before the time
--   * it never goes into the activity feed

create table if not exists public.meetups (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null unique references public.circles (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  name       text not null,
  latitude   double precision not null,
  longitude  double precision not null,
  meet_at    timestamptz not null,
  created_at timestamptz not null default now(),
  constraint meetups_name_length check (char_length(btrim(name)) between 1 and 40),
  constraint meetups_lat_range check (latitude between -90 and 90),
  constraint meetups_lng_range check (longitude between -180 and 180)
);

create table if not exists public.meetup_responses (
  meetup_id  uuid not null references public.meetups (id) on delete cascade,
  circle_id  uuid not null,
  user_id    uuid not null,
  status     text not null,
  arrived_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (meetup_id, user_id),
  constraint meetup_responses_membership_fk foreign key (circle_id, user_id)
    references public.circle_members (circle_id, user_id) on delete cascade,
  constraint meetup_responses_status_valid check (status in ('going', 'cant_go', 'arrived'))
);
create index if not exists meetup_responses_by_member on public.meetup_responses (circle_id, user_id);

-- For the notification limit. Survives cancelling.
create table if not exists private.meetup_sends (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  sent_at   timestamptz not null default now()
);
revoke all on private.meetup_sends from public, anon, authenticated;
alter table private.meetup_sends enable row level security;

revoke all on public.meetups, public.meetup_responses from anon, authenticated;
grant select on public.meetups, public.meetup_responses to authenticated;
alter table public.meetups enable row level security;
alter table public.meetup_responses enable row level security;

drop policy if exists meetups_select_member on public.meetups;
create policy meetups_select_member on public.meetups
  for select to authenticated
  using (meet_at > now() - interval '3 hours' and private.is_circle_member(circle_id));

drop policy if exists meetup_responses_select_member on public.meetup_responses;
create policy meetup_responses_select_member on public.meetup_responses
  for select to authenticated
  using (
    private.is_circle_member(circle_id)
    and exists (select 1 from public.meetups m where m.id = meetup_id and m.meet_at > now() - interval '3 hours')
  );

create or replace function public.create_meetup(
  p_circle    uuid,
  p_name      text,
  p_latitude  double precision,
  p_longitude double precision,
  p_at        timestamptz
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
    raise exception 'Give the meet-up a place name of up to 40 characters' using errcode = 'AX422';
  end if;
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'Invalid coordinates' using errcode = 'AX422';
  end if;
  if p_at is null or p_at not between now() - interval '5 minutes' and now() + interval '7 days' then
    raise exception 'Pick a time between now and a week from now' using errcode = 'AX422';
  end if;

  delete from public.meetups where circle_id = p_circle and meet_at <= now() - interval '3 hours';
  insert into public.meetups (circle_id, created_by, name, latitude, longitude, meet_at)
  values (p_circle, v_uid, v_name, p_latitude, p_longitude, p_at)
  on conflict (circle_id) do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'This circle already has a meet-up. Cancel it first' using errcode = 'AX409';
  end if;
  insert into public.meetup_responses (meetup_id, circle_id, user_id, status)
  values (v_id, p_circle, v_uid, 'going');

  -- Making and cancelling over and over still shows in the app, but stops
  -- buzzing everyone's phone.
  delete from private.meetup_sends where sent_at < now() - interval '1 hour';
  if (select count(*) from private.meetup_sends where circle_id = p_circle and user_id = v_uid) < 3 then
    insert into private.meetup_sends (circle_id, user_id) values (p_circle, v_uid);
    perform private.queue_push('meetup', p_circle, v_uid, v_id);
  end if;
  return v_id;
end;
$$;

create or replace function public.respond_meetup(p_meetup uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_meetup public.meetups;
begin
  select * into v_meetup from public.meetups where id = p_meetup and meet_at > now() - interval '3 hours';
  if v_meetup.id is null or not private.is_active_member(v_meetup.circle_id, v_uid) then
    raise exception 'That meet-up is over or was cancelled' using errcode = 'AX404';
  end if;
  if p_status is null or p_status not in ('going', 'cant_go', 'arrived') then
    raise exception 'Choose going or can’t go' using errcode = 'AX422';
  end if;
  if p_status = 'arrived' and now() < v_meetup.meet_at - interval '2 hours' then
    raise exception 'It’s too early to say you’re there' using errcode = 'AX409';
  end if;
  insert into public.meetup_responses (meetup_id, circle_id, user_id, status, arrived_at)
  values (p_meetup, v_meetup.circle_id, v_uid, p_status, case when p_status = 'arrived' then now() end)
  on conflict (meetup_id, user_id) do update
    set status = excluded.status, arrived_at = excluded.arrived_at, updated_at = now();
end;
$$;

create or replace function public.cancel_meetup(p_meetup uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_meetup public.meetups;
begin
  select * into v_meetup from public.meetups where id = p_meetup for update;
  if v_meetup.id is null or not private.is_active_member(v_meetup.circle_id, v_uid) then
    raise exception 'That meet-up is over or was cancelled' using errcode = 'AX404';
  end if;
  if v_meetup.created_by <> v_uid and not private.is_circle_admin(v_meetup.circle_id) then
    raise exception 'Only the person who set it, or the circle owner or an admin, can cancel it'
      using errcode = 'AX403';
  end if;
  delete from public.meetups where id = p_meetup;
end;
$$;

create or replace function private.notice_meetup_arrival()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.speed_mps, 0) > 8.4 or coalesce(new.accuracy_m, 0) > 150 then
    return null;
  end if;
  update public.meetup_responses r
     set status = 'arrived', arrived_at = now(), updated_at = now()
    from public.meetups m
   where m.id = r.meetup_id and m.circle_id = new.circle_id
     and r.user_id = new.user_id and r.status = 'going'
     and new.recorded_at >= r.updated_at
     and now() between m.meet_at - interval '2 hours' and m.meet_at + interval '3 hours'
     and exists (select 1 from public.location_shares s
                  where s.circle_id = new.circle_id and s.user_id = new.user_id and s.enabled)
     and extensions.st_distance(
           new.location,
           extensions.st_setsrid(extensions.st_makepoint(m.longitude, m.latitude), 4326)::extensions.geography
         ) <= 150;
  return null;
exception when others then
  -- A location must be saved whatever happens here.
  raise warning 'meet-up arrival not checked: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists member_locations_notice_meetup on public.member_locations;
create trigger member_locations_notice_meetup
  after insert or update of location on public.member_locations
  for each row execute function private.notice_meetup_arrival();

-- As in 0013, plus meet-ups.
create or replace function private.purge_expired_locations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.meetups where meet_at < now() - interval '3 hours';
  delete from public.place_alerts where at < now() - private.location_retention();
  delete from public.member_locations
   where received_at < now() - private.location_retention();
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- Push: one more kind, never urgent. Both functions are as in 0020 otherwise.
alter table private.push_queue drop constraint if exists push_queue_kind_check;
alter table private.push_queue add constraint push_queue_kind_check
  check (kind in ('sos', 'thread_late', 'thread_soon', 'place', 'announcement', 'meetup'));

create or replace function private.push_message(p_job private.push_queue)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_name   text := private.display_name_of(p_job.subject_id);
  v_circle text;
  v_sos    public.sos_alerts;
  v_thread public.safety_threads;
  v_alert  public.place_alerts;
  v_news   public.announcements;
  v_meet   public.meetups;
begin
  if p_job.kind = 'announcement' then
    select * into v_news from public.announcements where id = p_job.ref_id;
    if v_news.id is null then
      return null;
    end if;
    return jsonb_build_object('title', v_news.title, 'body', v_news.message, 'url', '/',
                              'tag', 'announcement', 'key', v_news.id::text);
  end if;

  select name into v_circle from public.circles where id = p_job.circle_id;

  if p_job.kind = 'sos' then
    select * into v_sos from public.sos_alerts where id = p_job.ref_id and status in ('active', 'acknowledged');
    -- Sending and cancelling over and over still shows in the app, but stops
    -- buzzing everyone's phone.
    if v_sos.id is null or (select count(*) from public.sos_alerts
                             where circle_id = v_sos.circle_id and created_by = v_sos.created_by
                               and created_at > v_sos.created_at - interval '10 minutes'
                               and created_at < v_sos.created_at) >= 5 then
      return null;
    end if;
    return jsonb_build_object('title', 'SOS from ' || v_name, 'body', v_circle || '. Open ARACHNEX to respond.',
                              'tag', 'sos-' || v_sos.id, 'key', 'sos', 'url', '/sos');

  elsif p_job.kind in ('thread_late', 'thread_soon') then
    select * into v_thread from public.safety_threads
     where id = p_job.ref_id and (due_at <= now()) = (p_job.kind = 'thread_late');
    if v_thread.id is null then
      return null;
    end if;
    return jsonb_build_object('tag', 'thread-' || v_thread.id, 'url', '/activity',
                              'key', floor(extract(epoch from v_thread.due_at) * 1000)::bigint::text)
      || case p_job.kind
        when 'thread_late' then jsonb_build_object(
          'title', v_name || '’s thread snapped',
          'body', v_circle || '. They’re late and haven’t been heard from. Open ARACHNEX.')
        else jsonb_build_object(
          'title', 'Are you there yet?',
          'body', 'Let go of your thread, or ' || v_circle || ' is told you’re late.')
      end;

  elsif p_job.kind = 'meetup' then
    select * into v_meet from public.meetups where id = p_job.ref_id and meet_at > now() - interval '3 hours';
    if v_meet.id is null then
      return null;
    end if;
    return jsonb_build_object('title', v_name || ' wants to meet at ' || v_meet.name,
                              'body', v_circle || '. Open ARACHNEX to say if you’re going.',
                              'url', '/', 'tag', 'meetup-' || p_job.circle_id, 'key', v_meet.id::text);

  else
    select * into v_alert from public.place_alerts a
     where a.circle_id = p_job.circle_id and a.user_id = p_job.subject_id and a.place_id = p_job.ref_id
       and exists (select 1 from public.location_shares s
                    where s.circle_id = a.circle_id and s.user_id = a.user_id and s.enabled and s.announce_places);
    if v_alert.user_id is null then
      return null;
    end if;
    return jsonb_build_object(
      'title', v_name || case v_alert.kind when 'arrived' then ' arrived at ' else ' left ' end
               || (select name from public.places where id = v_alert.place_id),
      'body', v_circle, 'url', '/circle',
      'tag', 'place-' || v_alert.circle_id || '-' || v_alert.user_id,
      'key', floor(extract(epoch from v_alert.at) * 1000)::bigint::text);
  end if;
end;
$$;

create or replace function public.claim_push()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job     private.push_queue;
  v_message jsonb;
  v_to      jsonb;
  v_jobs    jsonb := '[]'::jsonb;
begin
  for v_job in
    update private.push_queue q set claimed_at = now(), attempts = q.attempts + 1
     where q.id in (
       select id from private.push_queue
        where (claimed_at is null or claimed_at < now() - interval '1 minute')
          and attempts < 5 and created_at > now() - interval '1 hour'
        order by (kind = 'sos') desc, created_at
        limit 50
        for update skip locked)
    returning *
  loop
    v_message := private.push_message(v_job);
    v_to := null;
    if v_message is not null and v_job.kind = 'announcement' then
      select jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth))
        into v_to
        from public.push_subscriptions d
       where v_job.only_to is null or d.id = any (v_job.only_to);
    elsif v_message is not null then
      select jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth))
        into v_to
        from public.push_subscriptions d
        join public.circle_members m on m.user_id = d.user_id and m.circle_id = v_job.circle_id and m.status = 'active'
        left join public.user_settings s on s.user_id = d.user_id
       where (d.user_id = v_job.subject_id) = (v_job.kind = 'thread_soon')
         and (v_job.kind <> 'place' or coalesce(s.notify_places, true))
         and (v_job.only_to is null or d.id = any (v_job.only_to));
    end if;
    if v_to is null then
      delete from private.push_queue where id = v_job.id;
    else
      v_jobs := v_jobs || jsonb_build_object('id', v_job.id, 'urgent', v_job.kind not in ('place', 'announcement', 'meetup'),
                                             'message', v_message, 'to', v_to);
    end if;
  end loop;
  return v_jobs;
end;
$$;

revoke all on function private.notice_meetup_arrival(), private.push_message(private.push_queue) from public;
revoke all on function
  public.create_meetup(uuid, text, double precision, double precision, timestamptz),
  public.respond_meetup(uuid, text), public.cancel_meetup(uuid), public.claim_push()
from public, anon, authenticated;
grant execute on function
  public.create_meetup(uuid, text, double precision, double precision, timestamptz),
  public.respond_meetup(uuid, text), public.cancel_meetup(uuid)
to authenticated;
grant execute on function public.claim_push() to service_role;
