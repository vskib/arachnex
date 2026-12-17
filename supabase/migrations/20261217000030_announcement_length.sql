-- ARACHNEX 0030: announcements of up to 5,000 characters.
-- Needs 0021 (meetups) and 0029 (announcement links). Safe to run more than once.
--
-- A push can't carry that much, so phones get the first 300 characters and
-- the app shows the rest.

alter table public.announcements drop constraint if exists announcements_message_length;
alter table public.announcements add constraint announcements_message_length
  check (char_length(message) between 1 and 5000);

create or replace function public.send_announcement(
  p_title text, p_message text, p_url text default null, p_more_urls text[] default '{}')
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
  v_more    text[] := coalesce(p_more_urls, '{}');
  v_id      uuid;
begin
  if char_length(v_title) not between 1 and 80 then
    raise exception 'Give it a title of up to 80 characters' using errcode = 'AX422';
  end if;
  if char_length(v_message) not between 1 and 5000 then
    raise exception 'Write a message of up to 5000 characters' using errcode = 'AX422';
  end if;
  if cardinality(v_more) > 4 then
    raise exception 'You can add up to 5 links' using errcode = 'AX422';
  end if;
  if (v_url is not null and (char_length(v_url) > 500 or v_url !~ '^https://[^\s]+$'))
     or exists (select 1 from unnest(v_more) u
                 where u is null or char_length(u) > 500 or u !~ '^https://[^\s]+$') then
    raise exception 'The link must start with https://' using errcode = 'AX422';
  end if;

  perform pg_advisory_xact_lock(hashtext('arachnex-announcement-send'));
  delete from private.announcement_sends where sent_at < now() - interval '1 day';
  if (select count(*) from private.announcement_sends where sent_at > now() - interval '1 hour') >= 3 then
    raise exception 'You can send 3 announcements an hour' using errcode = 'AX429';
  end if;
  insert into private.announcement_sends default values;

  insert into public.announcements (title, message, url, more_urls, created_by)
  values (v_title, v_message, v_url, v_more, v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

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
    return jsonb_build_object('title', v_news.title, 'body', case when char_length(v_news.message) > 300
                              then left(v_news.message, 297) || '...' else v_news.message end, 'url', '/',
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
