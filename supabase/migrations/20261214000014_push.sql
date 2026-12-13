-- ARACHNEX 0014: Web Push, so alerts reach people whose app is closed.
-- Needs 0013. Safe to run more than once. Does nothing until push is set up
-- (README, "Push notifications").
--
--   something happens -> a row in private.push_queue, and a ping to the Edge
--   Function "push" -> it claims the row, sends, and the row is deleted.
--
--   * The queue holds only ids. The text is made when it is sent, so an SOS
--     that was closed or an arrival that was erased in between sends nothing.
--   * Rows are deleted once sent and after an hour at most: no history.
--   * Nothing here may ever stop an SOS from being saved, so queueing swallows
--     its own errors.
--   * Each minute a job looks for snapped threads and retries what failed.

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  else
    raise notice 'pg_net not available; push alerts will only go out from the minute job, if at all';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
-- One row per device. Whoever has these values can't read anything, but they
-- are still never readable through the API.
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_key unique (endpoint),
  -- Our server calls this address, so it may only be a browser's push service.
  constraint push_subscriptions_endpoint_known check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[!-~]+$'
  ),
  constraint push_subscriptions_keys_shape check (p256dh ~ '^[A-Za-z0-9_-]{87}$' and auth ~ '^[A-Za-z0-9_-]{22}$')
);
create index if not exists push_subscriptions_by_user on public.push_subscriptions (user_id, created_at);
revoke all on public.push_subscriptions from anon, authenticated;
alter table public.push_subscriptions enable row level security;

-- Where the Edge Function is, and the password it expects. One row, or none.
create table if not exists private.push_config (
  only_row     boolean primary key default true check (only_row),
  function_url text not null check (function_url ~ '^https?://'),
  secret       text not null check (char_length(secret) >= 32)
);
revoke all on private.push_config from public, anon, authenticated;
alter table private.push_config enable row level security;

create table if not exists private.push_queue (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('sos', 'thread_late', 'thread_soon', 'place')),
  circle_id  uuid not null references public.circles (id) on delete cascade,
  subject_id uuid not null references public.profiles (id) on delete cascade, -- whose SOS, thread or arrival
  ref_id     uuid not null, -- the alert, thread or place
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  attempts   integer not null default 0,
  only_to    uuid[] -- devices still to reach, after some failed
);
revoke all on private.push_queue from public, anon, authenticated;
alter table private.push_queue enable row level security;

-- The due time that was already announced, so each is announced once and more
-- time makes it count again.
alter table public.safety_threads add column if not exists late_pushed_for timestamptz;
alter table public.safety_threads add column if not exists soon_pushed_for timestamptz;

-- ---------------------------------------------------------------------------
-- Devices
-- ---------------------------------------------------------------------------
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  -- A device belongs to whoever is signed in on it now. Only that browser
  -- knows its endpoint, so nobody can take over someone else's.
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  -- Ten devices each; the oldest make way.
  delete from public.push_subscriptions
   where id in (select id from public.push_subscriptions where user_id = v_uid
                 order by created_at desc, (endpoint = p_endpoint) desc offset 10);
exception
  when check_violation or not_null_violation then
    raise exception 'This browser''s notification service isn''t supported' using errcode = 'AX422';
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = private.require_uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Queueing
-- ---------------------------------------------------------------------------
-- Wakes the Edge Function up. Carries no information about anyone. pg_net
-- sends it after this transaction commits, and doesn't make it wait.
create or replace function private.ping_push()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_config private.push_config;
begin
  select * into v_config from private.push_config;
  if not found or not exists (select 1 from pg_extension where extname = 'pg_net') then
    return;
  end if;
  perform net.http_post(
    url := v_config.function_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_config.secret),
    timeout_milliseconds := 25000
  );
end;
$$;

create or replace function private.queue_push(p_kind text, p_circle uuid, p_subject uuid, p_ref uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.push_config) then
    return;
  end if;
  -- Only someone's latest arrival matters.
  if p_kind = 'place' then
    delete from private.push_queue
     where kind = 'place' and circle_id = p_circle and subject_id = p_subject and claimed_at is null;
  end if;
  insert into private.push_queue (kind, circle_id, subject_id, ref_id) values (p_kind, p_circle, p_subject, p_ref);
  perform private.ping_push();
exception when others then
  -- The alert itself must be saved whatever happens to its notification.
  raise warning 'push not queued: %', sqlerrm;
end;
$$;

create or replace function private.push_on_sos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.queue_push('sos', new.circle_id, new.created_by, new.id);
  return null;
end;
$$;
drop trigger if exists sos_alerts_push on public.sos_alerts;
create trigger sos_alerts_push
  after insert on public.sos_alerts
  for each row execute function private.push_on_sos();

create or replace function private.push_on_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.queue_push('place', new.circle_id, new.user_id, new.place_id);
  return null;
end;
$$;
drop trigger if exists place_alerts_push on public.place_alerts;
create trigger place_alerts_push
  after insert or update on public.place_alerts
  for each row execute function private.push_on_place();

-- Every minute. Threads snap without anything happening, so someone has to look.
create or replace function private.push_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread public.safety_threads;
begin
  if not exists (select 1 from private.push_config) then
    return;
  end if;
  delete from private.push_queue where created_at < now() - interval '1 hour' or attempts >= 5;

  for v_thread in
    update public.safety_threads set late_pushed_for = due_at
     where due_at <= now() and due_at > now() - interval '1 hour' and late_pushed_for is distinct from due_at
    returning *
  loop
    perform private.queue_push('thread_late', v_thread.circle_id, v_thread.created_by, v_thread.id);
  end loop;

  -- A reminder 10 minutes before, or halfway through a short one.
  for v_thread in
    update public.safety_threads set soon_pushed_for = due_at
     where due_at > now() and soon_pushed_for is distinct from due_at
       and due_at - now() <= least(interval '10 minutes', (due_at - created_at) / 2)
    returning *
  loop
    perform private.queue_push('thread_soon', v_thread.circle_id, v_thread.created_by, v_thread.id);
  end loop;

  if exists (select 1 from private.push_queue
              where claimed_at is null or claimed_at < now() - interval '1 minute') then
    perform private.ping_push();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- What to say, or null if it's no longer true. `tag` makes a newer message
-- replace an older one; `key` tells the app a message it already showed.
-- Clock times are left out: the server doesn't know the reader's time zone.
-- ---------------------------------------------------------------------------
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
begin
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

-- ---------------------------------------------------------------------------
-- For the Edge Function only (service role)
-- ---------------------------------------------------------------------------
-- Takes up to 50 waiting jobs and says what to send where. A job that isn't
-- finished within a minute (a crash, or a device to retry) can be taken again.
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
    if v_message is not null then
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
      v_jobs := v_jobs || jsonb_build_object('id', v_job.id, 'urgent', v_job.kind <> 'place',
                                             'message', v_message, 'to', v_to);
    end if;
  end loop;
  return v_jobs;
end;
$$;

-- p_retry: devices that couldn't be reached for now. p_gone: devices whose
-- push service says they no longer exist.
create or replace function public.finish_push(p_job uuid, p_retry uuid[], p_gone uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions where id = any (p_gone);
  if coalesce(cardinality(p_retry), 0) = 0 then
    delete from private.push_queue where id = p_job;
  else
    update private.push_queue set only_to = p_retry where id = p_job;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.ping_push(), private.queue_push(text, uuid, uuid, uuid), private.push_on_sos(), private.push_on_place(),
  private.push_tick(), private.push_message(private.push_queue)
from public;
revoke all on function
  public.save_push_subscription(text, text, text), public.delete_push_subscription(text),
  public.claim_push(), public.finish_push(uuid, uuid[], uuid[])
from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text), public.delete_push_subscription(text)
  to authenticated;
grant execute on function public.claim_push(), public.finish_push(uuid, uuid[], uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- The minute job, if pg_cron is enabled. It writes a log line on every run,
-- so old ones are cleared daily. If you enable it later, see the README.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('arachnex-push', '* * * * *', 'select private.push_tick()');
    perform cron.schedule('arachnex-cron-log', '41 3 * * *',
      'delete from cron.job_run_details where end_time < now() - interval ''2 days''');
  end if;
end;
$$;
