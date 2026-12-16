-- ARACHNEX 0020: the developer account and announcements to every user.
-- Needs 0014 (push) and 0019 (rating feedback). Safe to run more than once.
--
--   * The developer is whoever is listed in private.developers. Nothing in
--     the API can write that table: add yourself once with SQL (README,
--     "Developer account").
--   * An announcement is shown in everyone's bell, and pushed once to every
--     device that has push on. The push opens the app; the link (if any) is
--     in the bell, because tapping a push only ever opens an in-app path.
--   * At most 3 sends an hour, counted from a log that deleting doesn't touch.

-- ---------------------------------------------------------------------------
-- Who the developer is
-- ---------------------------------------------------------------------------
create table if not exists private.developers (
  user_id uuid primary key references public.profiles (id) on delete cascade
);
revoke all on private.developers from public, anon, authenticated;
alter table private.developers enable row level security;

create or replace function private.require_developer()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  if not exists (select 1 from private.developers where user_id = v_uid) then
    raise exception 'Only the ARACHNEX developer can do that' using errcode = 'AX403';
  end if;
  return v_uid;
end;
$$;

create or replace function public.am_i_developer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.developers where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Announcements
-- ---------------------------------------------------------------------------
create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  message    text not null,
  url        text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint announcements_title_length check (char_length(title) between 1 and 80),
  constraint announcements_message_length check (char_length(message) between 1 and 500),
  constraint announcements_url_https check (url is null or (char_length(url) <= 500 and url ~ '^https://[^\s]+$'))
);
create index if not exists announcements_by_time on public.announcements (created_at desc);

alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to authenticated;
drop policy if exists announcements_select_all on public.announcements;
create policy announcements_select_all on public.announcements
  for select to authenticated
  using (true);

-- One row per send, kept for the hourly limit. Holds no text.
create table if not exists private.announcement_sends (
  sent_at timestamptz not null default now()
);
revoke all on private.announcement_sends from public, anon, authenticated;
alter table private.announcement_sends enable row level security;

create or replace function public.send_announcement(p_title text, p_message text, p_url text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := private.require_developer();
  v_title   text := btrim(coalesce(p_title, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_url     text := nullif(btrim(coalesce(p_url, '')), '');
  v_id      uuid;
begin
  if char_length(v_title) not between 1 and 80 then
    raise exception 'Give it a title of up to 80 characters' using errcode = 'AX422';
  end if;
  if char_length(v_message) not between 1 and 500 then
    raise exception 'Write a message of up to 500 characters' using errcode = 'AX422';
  end if;
  if v_url is not null and (char_length(v_url) > 500 or v_url !~ '^https://[^\s]+$') then
    raise exception 'The link must start with https://' using errcode = 'AX422';
  end if;

  -- Serialise sends, so two at once can't both slip under the limit.
  perform pg_advisory_xact_lock(hashtext('arachnex-announcement-send'));
  delete from private.announcement_sends where sent_at < now() - interval '1 day';
  if (select count(*) from private.announcement_sends where sent_at > now() - interval '1 hour') >= 3 then
    raise exception 'You can send 3 announcements an hour' using errcode = 'AX429';
  end if;
  insert into private.announcement_sends default values;

  insert into public.announcements (title, message, url, created_by)
  values (v_title, v_message, v_url, v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.delete_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_developer();
  delete from public.announcements where id = p_id;
end;
$$;

create or replace function public.list_app_feedback()
returns table (username text, rating smallint, feedback text, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_developer();
  return query
    select p.username, r.rating, r.feedback, r.updated_at
      from public.app_ratings r
      join public.profiles p on p.id = r.user_id
     where r.feedback is not null
     order by r.updated_at desc
     limit 200;
end;
$$;

-- ---------------------------------------------------------------------------
-- Push: a new kind with no circle, sent to every device
-- ---------------------------------------------------------------------------
alter table private.push_queue alter column circle_id drop not null;
alter table private.push_queue drop constraint if exists push_queue_kind_check;
alter table private.push_queue add constraint push_queue_kind_check
  check (kind in ('sos', 'thread_late', 'thread_soon', 'place', 'announcement'));

create or replace function private.push_on_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.queue_push('announcement', null, new.created_by, new.id);
  return null;
end;
$$;
drop trigger if exists announcements_push on public.announcements;
create trigger announcements_push
  after insert on public.announcements
  for each row execute function private.push_on_announcement();

-- As in 0014, plus 'announcement'.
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

-- As in 0014, plus 'announcement': every device, no circle, the sender's too.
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
      v_jobs := v_jobs || jsonb_build_object('id', v_job.id, 'urgent', v_job.kind not in ('place', 'announcement'),
                                             'message', v_message, 'to', v_to);
    end if;
  end loop;
  return v_jobs;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function
  private.require_developer(), private.push_on_announcement(), private.push_message(private.push_queue)
from public;
revoke all on function
  public.am_i_developer(), public.send_announcement(text, text, text), public.delete_announcement(uuid),
  public.list_app_feedback(), public.claim_push()
from public, anon, authenticated;
grant execute on function
  public.am_i_developer(), public.send_announcement(text, text, text), public.delete_announcement(uuid),
  public.list_app_feedback()
to authenticated;
grant execute on function public.claim_push() to service_role;
